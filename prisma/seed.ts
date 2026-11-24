/**
 * Idempotent demo seed: safe to run repeatedly (everything is upserted).
 *
 *   npm run db:seed
 *
 * Every demo account gets the password in SEED_DEMO_PASSWORD. Demo emails use the
 * reserved `.test` TLD, so the app never tries to deliver mail to them.
 */
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient, type RoleName } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { toQuestionRecord } from "../src/lib/questions/persist";
import { parseSheetRow } from "../src/lib/questions/spreadsheet/rows";
import { publishExam } from "../src/features/exams/publish-service";
import { simulateFinishedAttempts } from "./seed-attempts";
import { SEED_EXAMS } from "./seed-data/exams";
import { SEED_BANKS } from "./seed-data/questions";

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString)
  throw new Error("DATABASE_URL (or DATABASE_URL_UNPOOLED) must be set to seed.");

const demoPassword = process.env.SEED_DEMO_PASSWORD;
if (!demoPassword || demoPassword.length < 10) {
  throw new Error("Set SEED_DEMO_PASSWORD (at least 10 characters) before seeding demo accounts.");
}

const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });

const ROLES: Array<{ name: RoleName; description: string }> = [
  { name: "ADMIN", description: "Manages users, subjects, settings and platform reports." },
  { name: "TEACHER", description: "Builds question banks and exams, grades and reviews results." },
  { name: "STUDENT", description: "Takes assigned exams and reviews their results." },
];

const ADMIN = { name: "Ada Admin", email: "admin@examflow.test" };
const TEACHERS = [
  { name: "Tariq Rahman", email: "teacher@examflow.test" },
  { name: "Mei Lin Chen", email: "teacher2@examflow.test" },
];
const STUDENT_NAMES = [
  "Sam Student",
  "Nadia Islam",
  "Lucas Moreau",
  "Aisha Bello",
  "Kenji Watanabe",
  "Priya Nair",
  "Omar Haddad",
  "Sofia Rossi",
  "Daniel Okafor",
  "Elif Yilmaz",
  "Mateo Garcia",
  "Hana Kim",
];
const STUDENTS = STUDENT_NAMES.map((name, i) => ({
  name,
  email: i === 0 ? "student@examflow.test" : `student${i + 1}@examflow.test`,
}));
/** Chance of knowing an easy question, per student (for simulated demo attempts). */
const ABILITY = [0.8, 0.62, 0.48, 0.92, 0.35, 0.7, 0.57, 0.66, 0.5, 0.74, 0.45, 0.85];

const SUBJECTS = [
  {
    code: "CSE-201",
    name: "Database Systems",
    description: "Relational model, SQL, normalisation, transactions and indexing.",
    topics: ["SQL", "Normalization", "Transactions", "Indexing", "ER Modeling"],
    teacherEmails: ["teacher@examflow.test"],
  },
  {
    code: "MAT-101",
    name: "Calculus I",
    description: "Limits, derivatives, integrals and their applications.",
    topics: ["Limits", "Derivatives", "Integrals", "Series"],
    teacherEmails: ["teacher2@examflow.test", "teacher@examflow.test"],
  },
];

const GROUPS = [
  {
    code: "CSE-3A",
    name: "CSE 3rd Year — Section A",
    subjectCode: "CSE-201",
    ownerEmail: "teacher@examflow.test",
    memberIndexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  },
  {
    code: "MATH-1B",
    name: "Calculus Foundations — Group B",
    subjectCode: "MAT-101",
    ownerEmail: "teacher2@examflow.test",
    memberIndexes: [0, 4, 5, 6, 7, 8, 9, 10, 11],
  },
];

const SETTINGS: Array<{ key: string; value: boolean | string }> = [
  { key: "auth.selfRegistration", value: true },
  { key: "app.timezone", value: "UTC" },
  { key: "email.enabled", value: true },
];

async function main() {
  console.info("Seeding roles…");
  const roleIds = new Map<RoleName, string>();
  for (const role of ROLES) {
    const row = await db.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
    roleIds.set(role.name, row.id);
  }

  console.info("Seeding settings…");
  for (const setting of SETTINGS) {
    await db.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: { key: setting.key, value: setting.value },
    });
  }

  console.info("Seeding demo users…");
  const passwordHash = await hashPassword(demoPassword!);
  const verifiedAt = new Date();
  const userIds = new Map<string, string>();
  const people: Array<{ name: string; email: string; role: RoleName }> = [
    { ...ADMIN, role: "ADMIN" },
    ...TEACHERS.map((t) => ({ ...t, role: "TEACHER" as const })),
    ...STUDENTS.map((s) => ({ ...s, role: "STUDENT" as const })),
  ];
  for (const person of people) {
    const user = await db.user.upsert({
      where: { email: person.email },
      update: {
        name: person.name,
        passwordHash,
        roleId: roleIds.get(person.role)!,
        status: "ACTIVE",
      },
      create: {
        name: person.name,
        email: person.email,
        passwordHash,
        roleId: roleIds.get(person.role)!,
        emailVerifiedAt: verifiedAt,
      },
    });
    userIds.set(person.email, user.id);
  }

  console.info("Seeding subjects, topics and teacher assignments…");
  const subjectIds = new Map<string, string>();
  for (const subject of SUBJECTS) {
    const row = await db.subject.upsert({
      where: { code: subject.code },
      update: { name: subject.name, description: subject.description },
      create: { code: subject.code, name: subject.name, description: subject.description },
    });
    subjectIds.set(subject.code, row.id);
    for (const topic of subject.topics) {
      await db.topic.upsert({
        where: { subjectId_name: { subjectId: row.id, name: topic } },
        update: {},
        create: { subjectId: row.id, name: topic },
      });
    }
    for (const email of subject.teacherEmails) {
      const teacherId = userIds.get(email)!;
      await db.subjectTeacher.upsert({
        where: { subjectId_teacherId: { subjectId: row.id, teacherId } },
        update: {},
        create: { subjectId: row.id, teacherId },
      });
    }
  }

  console.info("Seeding groups…");
  for (const group of GROUPS) {
    const row = await db.group.upsert({
      where: { code: group.code },
      update: { name: group.name, subjectId: subjectIds.get(group.subjectCode) },
      create: {
        code: group.code,
        name: group.name,
        subjectId: subjectIds.get(group.subjectCode),
        createdById: userIds.get(group.ownerEmail)!,
      },
    });
    for (const index of group.memberIndexes) {
      const studentId = userIds.get(STUDENTS[index]!.email)!;
      await db.groupMember.upsert({
        where: { groupId_studentId: { groupId: row.id, studentId } },
        update: {},
        create: { groupId: row.id, studentId },
      });
    }
  }

  console.info("Seeding question banks…");
  let questionCount = 0;
  for (const bank of SEED_BANKS) {
    const subjectId = subjectIds.get(bank.subjectCode)!;
    const ownerId = userIds.get(bank.ownerEmail)!;
    await db.questionBank.upsert({
      where: { id: bank.id },
      update: {
        name: bank.name,
        description: bank.description,
        visibility: bank.visibility,
        subjectId,
        ownerId,
      },
      create: {
        id: bank.id,
        name: bank.name,
        description: bank.description,
        visibility: bank.visibility,
        subjectId,
        ownerId,
      },
    });

    for (const [index, row] of bank.questions.entries()) {
      // Same parser and validation as a teacher's spreadsheet import.
      const parsed = parseSheetRow(row);
      if (!parsed.ok) {
        throw new Error(
          `Seed question ${bank.id} #${index + 1} is invalid: ${JSON.stringify(parsed.errors)}`,
        );
      }
      const id = `${bank.id}-q${String(index + 1).padStart(2, "0")}`;
      const { record, options } = toQuestionRecord({
        ...parsed.question,
        bankId: bank.id,
        topicIds: [],
      });

      const topicIds: string[] = [];
      for (const name of parsed.topicNames) {
        const topic = await db.topic.upsert({
          where: { subjectId_name: { subjectId, name } },
          update: {},
          create: { subjectId, name },
        });
        topicIds.push(topic.id);
      }

      await db.question.upsert({
        where: { id },
        update: { ...record, archived: false },
        create: { id, bankId: bank.id, authorId: ownerId, ...record },
      });
      await db.option.deleteMany({ where: { questionId: id } });
      await db.option.createMany({
        data: options.map((o, i) => ({
          id: `${id}-o${i + 1}`,
          questionId: id,
          text: o.text,
          isCorrect: o.isCorrect,
          position: o.position,
        })),
      });
      await db.questionTopic.deleteMany({ where: { questionId: id } });
      await db.questionTopic.createMany({
        data: topicIds.map((topicId) => ({ questionId: id, topicId })),
      });
      questionCount++;
    }
  }
  console.info(`  ${SEED_BANKS.length} banks, ${questionCount} questions.`);

  console.info("Seeding exams…");
  const now = new Date();
  const hours = (h: number) => new Date(now.getTime() + h * 60 * 60 * 1000);
  for (const spec of SEED_EXAMS) {
    const existing = await db.exam.findUnique({
      where: { id: spec.id },
      select: { _count: { select: { attempts: true } } },
    });
    if (existing && existing._count.attempts > 0) {
      console.info(`  ${spec.title}: has attempts, left unchanged.`);
      continue;
    }
    // Recreate from scratch so windows stay relative to "now" on every seed run.
    if (existing) await db.exam.delete({ where: { id: spec.id } });

    const subjectId = subjectIds.get(spec.subjectCode)!;
    const ownerId = userIds.get(spec.ownerEmail)!;
    const isPast = spec.endsInHours <= 0;
    // Publishing requires a future window; past exams are published first, then moved back.
    const startsAt = isPast ? hours(1) : hours(spec.startsInHours);
    const endsAt = isPast ? hours(2 + spec.durationMinutes / 60) : hours(spec.endsInHours);

    await db.exam.create({
      data: {
        id: spec.id,
        title: spec.title,
        instructions: spec.instructions ?? null,
        subjectId,
        createdById: ownerId,
        durationMinutes: spec.durationMinutes,
        startsAt,
        endsAt,
        passMarks: spec.passMarks,
        negativeMarkPercent: spec.negativeMarkPercent,
        maxAttempts: spec.maxAttempts,
        resultsVisibility: spec.resultsVisibility,
        reviewMode: spec.reviewMode,
        requireFullscreen: spec.requireFullscreen ?? false,
      },
    });

    const fixedQuestions = await db.question.findMany({
      where: { id: { in: spec.fixed } },
      select: { id: true, defaultMarks: true },
    });
    await db.examQuestion.createMany({
      data: spec.fixed.map((questionId, position) => ({
        examId: spec.id,
        questionId,
        position,
        marks: fixedQuestions.find((q) => q.id === questionId)!.defaultMarks,
      })),
    });

    for (const [position, rule] of spec.rules.entries()) {
      const topic = rule.topic
        ? await db.topic.findUniqueOrThrow({
            where: { subjectId_name: { subjectId, name: rule.topic } },
          })
        : null;
      await db.examRule.create({
        data: {
          examId: spec.id,
          position,
          count: rule.count,
          marksEach: rule.marksEach,
          difficulty: rule.difficulty ?? null,
          topicId: topic?.id ?? null,
        },
      });
    }

    for (const code of spec.groupCodes) {
      const group = await db.group.findUniqueOrThrow({ where: { code } });
      await db.examAssignment.create({
        data: { examId: spec.id, groupId: group.id, assignedById: ownerId },
      });
    }

    if (spec.publish) {
      // The same publish service the teacher's "Publish" button uses.
      const outcome = await publishExam(db, spec.id, now);
      if (!outcome.ok)
        throw new Error(`Could not publish ${spec.title}: ${outcome.problems.join(" ")}`);
      if (isPast) {
        await db.exam.update({
          where: { id: spec.id },
          data: { startsAt: hours(spec.startsInHours), endsAt: hours(spec.endsInHours) },
        });
      }
    }
    console.info(`  ${spec.title}: ${spec.publish ? "published" : "draft"}.`);

    if (spec.simulate && spec.publish && isPast) {
      const count = await simulateFinishedAttempts(db, {
        examId: spec.id,
        teacherId: ownerId,
        students: spec.simulate.studentIndexes.map((i) => ({
          id: userIds.get(STUDENTS[i]!.email)!,
          email: STUDENTS[i]!.email,
          ability: ABILITY[i % ABILITY.length]!,
        })),
        gradeEssaysFor: spec.simulate.gradeEssaysFor,
      });
      console.info(`    ${count} finished attempts simulated and graded.`);
    }
  }

  console.info(
    `Done. Demo accounts: ${ADMIN.email}, ${TEACHERS.map((t) => t.email).join(", ")}, ` +
      `${STUDENTS.length} students (student@examflow.test …). Password: value of SEED_DEMO_PASSWORD.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
