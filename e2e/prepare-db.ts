/**
 * Prepares the database for an end-to-end run (`tsx e2e/prepare-db.ts`, started by the
 * Playwright global setup because the generated Prisma client is an ES module). It only touches its own data: an "E2E student"
 * account and exams whose title starts with "E2E ", recreated on every run so tests are
 * repeatable and never consume the demo accounts' attempts. Run it against a development or
 * test database only (never production).
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { PrismaNeon } from "@prisma/adapter-neon";
import sharp from "sharp";
import { PrismaClient } from "../src/generated/prisma/client";
import { publishExam } from "../src/features/exams/publish-service";
import { hashPassword } from "../src/lib/auth/password";
import { processQuestionImage } from "../src/lib/images/question-image";
import {
  E2E,
  EXAM_QUESTION_PREFIX,
  FIXTURE_PATH,
  PICTURE_QUESTION_PREFIX,
  type E2EFixture,
  type FixtureQuestion,
} from "./fixture";

const PICTURE_ALT = "Bar chart with three blue bars of rising height";

/** A small generated chart, so the run needs no image files. */
async function testPicture(): Promise<Buffer> {
  const bar = (height: number) =>
    sharp({ create: { width: 80, height, channels: 3, background: "#1d4ed8" } })
      .png()
      .toBuffer();
  return sharp({ create: { width: 480, height: 240, channels: 3, background: "#f8fafc" } })
    .composite([
      { input: await bar(60), left: 60, top: 160 },
      { input: await bar(120), left: 200, top: 100 },
      { input: await bar(200), left: 340, top: 20 },
    ])
    .png()
    .toBuffer();
}

const QUESTION_TYPES = ["SINGLE_CHOICE", "TRUE_FALSE", "MULTIPLE_CHOICE", "NUMERIC"] as const;

async function prepare() {
  if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") {
    throw new Error("Refusing to prepare end-to-end data in a production environment.");
  }
  const password = process.env.SEED_DEMO_PASSWORD;
  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!password || !connectionString) {
    throw new Error(
      "E2E tests need DATABASE_URL and SEED_DEMO_PASSWORD (run `npm run db:seed` first).",
    );
  }
  const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
  try {
    const now = new Date();
    const [teacher, subject, studentRole] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { email: E2E.teacherEmail } }),
      db.subject.findUniqueOrThrow({ where: { code: E2E.subjectCode } }),
      db.role.findUniqueOrThrow({ where: { name: "STUDENT" } }),
    ]);

    const student = await db.user.upsert({
      where: { email: E2E.studentEmail },
      update: { status: "ACTIVE", emailVerifiedAt: now, roleId: studentRole.id },
      create: {
        email: E2E.studentEmail,
        name: "E2E Student",
        passwordHash: await hashPassword(password),
        roleId: studentRole.id,
        emailVerifiedAt: now,
      },
    });

    // Remove earlier runs' exams (attempts and results first: they restrict deletion).
    const old = await db.exam.findMany({
      where: { title: { startsWith: "E2E " }, createdById: teacher.id },
      select: { id: true },
    });
    const oldIds = old.map((e) => e.id);
    await db.result.deleteMany({ where: { examId: { in: oldIds } } });
    await db.attempt.deleteMany({ where: { examId: { in: oldIds } } });
    await db.exam.deleteMany({ where: { id: { in: oldIds } } });
    await db.notification.deleteMany({ where: { userId: student.id } });
    // Questions made by the picture-upload and exam-question tests, then unused pictures.
    await db.question.deleteMany({
      where: {
        authorId: teacher.id,
        OR: [
          { stem: { startsWith: PICTURE_QUESTION_PREFIX } },
          { stem: { startsWith: EXAM_QUESTION_PREFIX } },
        ],
        examQuestions: { none: {} },
      },
    });
    await db.questionImage.deleteMany({
      where: { uploadedById: teacher.id, questions: { none: {} }, examQuestions: { none: {} } },
    });

    // Login attempts are rate limited; a test database starts every run with a clean slate.
    await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: "login:" } } });

    // One question of each auto-graded type from the subject's banks.
    const picked = [];
    for (const type of QUESTION_TYPES) {
      const question = await db.question.findFirst({
        where: { type, archived: false, bank: { subjectId: subject.id, ownerId: teacher.id } },
        orderBy: { createdAt: "asc" },
        include: { options: { orderBy: { position: "asc" } } },
      });
      if (!question) throw new Error(`The seed has no ${type} question in ${E2E.subjectCode}.`);
      picked.push(question);
    }

    const exam = await db.exam.create({
      data: {
        subjectId: subject.id,
        createdById: teacher.id,
        title: `E2E quiz ${now.toISOString().slice(0, 16)}`,
        instructions: "Created by the end-to-end tests.",
        durationMinutes: 30,
        startsAt: new Date(now.getTime() + 60_000),
        endsAt: new Date(now.getTime() + 3 * 60 * 60_000),
        passMarks: "1",
        maxAttempts: 5,
        requireFullscreen: false,
        resultsVisibility: "IMMEDIATE",
        reviewMode: "FULL",
        questions: {
          create: picked.map((q, position) => ({
            questionId: q.id,
            position,
            marks: q.defaultMarks,
          })),
        },
        assignments: { create: { studentId: student.id, assignedById: teacher.id } },
      },
    });
    const outcome = await publishExam(db, exam.id, now);
    if (!outcome.ok)
      throw new Error(`Could not publish the E2E exam: ${outcome.problems.join(" ")}`);
    // Open it now (publishing needs a future start, so it was moved back afterwards).
    await db.exam.update({
      where: { id: exam.id },
      data: { startsAt: new Date(now.getTime() - 60_000) },
    });

    // Give the first question a picture in this exam's frozen copy (the bank stays unchanged).
    const processed = await processQuestionImage(await testPicture());
    if (!processed.ok) throw new Error(`Could not prepare the test picture: ${processed.error}`);
    const picture = await db.questionImage.create({
      data: {
        data: new Uint8Array(processed.image.data),
        width: processed.image.width,
        height: processed.image.height,
        sizeBytes: processed.image.sizeBytes,
        uploadedById: teacher.id,
      },
    });
    const firstRow = await db.examQuestion.findFirstOrThrow({
      where: { examId: exam.id, questionId: picked[0]!.id },
    });
    await db.examQuestion.update({
      where: { id: firstRow.id },
      data: {
        imageId: picture.id,
        snapshot: {
          ...(firstRow.snapshot as Record<string, unknown>),
          image: { id: picture.id, alt: PICTURE_ALT, width: picture.width, height: picture.height },
        },
      },
    });

    // An open exam with one written question (students may add photos of their paper).
    const essay = await db.question.findFirst({
      where: {
        type: "ESSAY",
        archived: false,
        bank: { subjectId: subject.id, ownerId: teacher.id },
      },
      orderBy: { createdAt: "asc" },
    });
    if (!essay) throw new Error(`The seed has no ESSAY question in ${E2E.subjectCode}.`);
    const written = await db.exam.create({
      data: {
        subjectId: subject.id,
        createdById: teacher.id,
        title: `E2E written ${now.toISOString().slice(0, 16)}`,
        durationMinutes: 30,
        startsAt: new Date(now.getTime() + 60_000),
        endsAt: new Date(now.getTime() + 3 * 60 * 60_000),
        resultsVisibility: "IMMEDIATE",
        reviewMode: "FULL",
        questions: {
          create: { questionId: essay.id, position: 0, marks: essay.defaultMarks },
        },
        assignments: { create: { studentId: student.id, assignedById: teacher.id } },
      },
    });
    const writtenOutcome = await publishExam(db, written.id, now);
    if (!writtenOutcome.ok) {
      throw new Error(`Could not publish the written exam: ${writtenOutcome.problems.join(" ")}`);
    }
    await db.exam.update({
      where: { id: written.id },
      data: { startsAt: new Date(now.getTime() - 60_000) },
    });

    // A draft without questions: the teacher writes one inside it.
    const draft = await db.exam.create({
      data: {
        subjectId: subject.id,
        createdById: teacher.id,
        title: `E2E draft ${now.toISOString().slice(0, 16)}`,
        durationMinutes: 20,
        startsAt: new Date(now.getTime() + 24 * 60 * 60_000),
        endsAt: new Date(now.getTime() + 48 * 60 * 60_000),
      },
    });

    // An open exam with no invitations: a test invites the E2E student and checks the bell.
    const inviteExam = await db.exam.create({
      data: {
        subjectId: subject.id,
        createdById: teacher.id,
        title: `E2E invite ${now.toISOString().slice(0, 16)}`,
        durationMinutes: 20,
        startsAt: new Date(now.getTime() + 60_000),
        endsAt: new Date(now.getTime() + 3 * 60 * 60_000),
        questions: {
          create: { questionId: picked[0]!.id, position: 0, marks: picked[0]!.defaultMarks },
        },
      },
    });
    const inviteOutcome = await publishExam(db, inviteExam.id, now);
    if (!inviteOutcome.ok) {
      throw new Error(`Could not publish the invite exam: ${inviteOutcome.problems.join(" ")}`);
    }
    await db.exam.update({
      where: { id: inviteExam.id },
      data: { startsAt: new Date(now.getTime() - 60_000) },
    });

    const questions: FixtureQuestion[] = picked.map((q) => ({
      type: q.type as FixtureQuestion["type"],
      stem: q.stem,
      correctOptions: q.options.filter((o) => o.isCorrect).map((o) => o.text),
      numericAnswer: q.numericAnswer?.toString() ?? null,
    }));
    const fixture: E2EFixture = {
      examId: exam.id,
      examTitle: exam.title,
      questions,
      image: { id: picture.id, stem: picked[0]!.stem, alt: PICTURE_ALT },
      written: { examId: written.id, examTitle: written.title, stem: essay.stem },
      draftExamId: draft.id,
      invite: { examId: inviteExam.id, examTitle: inviteExam.title },
    };
    writeFileSync(FIXTURE_PATH, JSON.stringify(fixture, null, 2));
  } finally {
    await db.$disconnect();
  }
}

prepare().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
