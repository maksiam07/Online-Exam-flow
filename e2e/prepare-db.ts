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
import { PrismaClient } from "../src/generated/prisma/client";
import { publishExam } from "../src/features/exams/publish-service";
import { hashPassword } from "../src/lib/auth/password";
import { E2E, FIXTURE_PATH, type E2EFixture, type FixtureQuestion } from "./fixture";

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

    const questions: FixtureQuestion[] = picked.map((q) => ({
      type: q.type as FixtureQuestion["type"],
      stem: q.stem,
      correctOptions: q.options.filter((o) => o.isCorrect).map((o) => o.text),
      numericAnswer: q.numericAnswer?.toString() ?? null,
    }));
    const fixture: E2EFixture = { examId: exam.id, examTitle: exam.title, questions };
    writeFileSync(FIXTURE_PATH, JSON.stringify(fixture, null, 2));
  } finally {
    await db.$disconnect();
  }
}

prepare().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
