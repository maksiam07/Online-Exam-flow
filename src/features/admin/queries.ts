import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { examPhase } from "@/lib/exams/phase";
import { db } from "@/lib/server/db";
import type { AuditFilters, UserFilters } from "@/lib/validation/admin";

export const ADMIN_PAGE_SIZE = 25;
export const AUDIT_PAGE_SIZE = 50;

// ─────────────────────────────── Users ───────────────────────────────

function userWhere(filters: UserFilters): Prisma.UserWhereInput {
  const where: Prisma.UserWhereInput = {};
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  if (filters.role) where.role = { name: filters.role };
  if (filters.status === "UNVERIFIED") where.emailVerifiedAt = null;
  else if (filters.status) where.status = filters.status;
  return where;
}

export async function listUsers(filters: UserFilters, page: number) {
  const where = userWhere(filters);
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { name: true } },
      },
    }),
  ]);
  return { total, users, pages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export function countActiveAdmins(): Promise<number> {
  return db.user.count({ where: { role: { name: "ADMIN" }, status: "ACTIVE" } });
}

/** Whether an account owns anything tied to its role (see `canChangeRole`). */
export async function accountActivity(userId: string) {
  const [exams, banks, groupsCreated, attempts, memberships] = await Promise.all([
    db.exam.count({ where: { createdById: userId } }),
    db.questionBank.count({ where: { ownerId: userId } }),
    db.group.count({ where: { createdById: userId } }),
    db.attempt.count({ where: { studentId: userId } }),
    db.groupMember.count({ where: { studentId: userId } }),
  ]);
  return {
    exams,
    banks,
    groupsCreated,
    attempts,
    memberships,
    any: exams + banks + groupsCreated + attempts + memberships > 0,
  };
}

export async function getUserDetail(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      role: { select: { name: true } },
      subjectsTaught: { select: { subjectId: true } },
    },
  });
  if (!user) return null;
  const [activity, activeAdmins, subjects, recent] = await Promise.all([
    accountActivity(userId),
    countActiveAdmins(),
    db.subject.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, archived: true },
    }),
    db.auditLog.findMany({
      where: { OR: [{ actorId: userId }, { entityType: "User", entityId: userId }] },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        createdAt: true,
        ip: true,
        actor: { select: { name: true } },
      },
    }),
  ]);
  return {
    user: { ...user, subjectIds: user.subjectsTaught.map((s) => s.subjectId) },
    activity,
    activeAdmins,
    subjects,
    recent,
  };
}

// ────────────────────────────── Subjects ──────────────────────────────

export function listSubjects() {
  return db.subject.findMany({
    orderBy: [{ archived: "asc" }, { code: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      archived: true,
      _count: { select: { teachers: true, exams: true, questionBanks: true, groups: true } },
    },
  });
}

export async function getSubjectDetail(subjectId: string) {
  const [subject, teachers] = await Promise.all([
    db.subject.findUnique({
      where: { id: subjectId },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        archived: true,
        teachers: { select: { teacherId: true } },
        topics: {
          orderBy: { name: "asc" },
          select: { id: true, name: true, _count: { select: { questions: true } } },
        },
        _count: { select: { exams: true, questionBanks: true, groups: true } },
      },
    }),
    db.user.findMany({
      where: { role: { name: "TEACHER" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, status: true },
    }),
  ]);
  if (!subject) return null;
  return {
    subject: { ...subject, teacherIds: subject.teachers.map((t) => t.teacherId) },
    teachers,
  };
}

export function listAllSubjectsForForms() {
  return db.subject.findMany({
    where: { archived: false },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
}

// ────────────────────────────── Audit log ──────────────────────────────

function startOfDayUtc(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export async function listAuditLog(filters: AuditFilters, page: number) {
  const where: Prisma.AuditLogWhereInput = {};
  if (filters.area) where.action = { startsWith: `${filters.area}.` };
  if (filters.actor) {
    where.actor = {
      OR: [
        { email: { contains: filters.actor, mode: "insensitive" } },
        { name: { contains: filters.actor, mode: "insensitive" } },
      ],
    };
  }
  if (filters.entity) where.entityId = filters.entity;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: startOfDayUtc(filters.from) } : {}),
      ...(filters.to
        ? { lt: new Date(startOfDayUtc(filters.to).getTime() + 24 * 60 * 60 * 1000) }
        : {}),
    };
  }
  const [total, entries] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        ip: true,
        userAgent: true,
        createdAt: true,
        actor: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);
  return { total, entries, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}

// ─────────────────────────────── Reports ───────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/** Platform-wide figures for the admin reports page. */
export async function getPlatformReport(now: Date) {
  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const [exams, attempts30, results, emailStats, subjects] = await Promise.all([
    db.exam.findMany({
      orderBy: [{ startsAt: "desc" }],
      take: 500,
      select: {
        id: true,
        title: true,
        status: true,
        startsAt: true,
        endsAt: true,
        subject: { select: { id: true, code: true } },
        createdBy: { select: { name: true } },
        _count: { select: { attempts: true } },
      },
    }),
    db.attempt.findMany({
      where: { startedAt: { gte: since30 } },
      select: { startedAt: true },
    }),
    db.result.findMany({
      select: { examId: true, studentId: true, percentage: true, passed: true },
      take: 20000,
    }),
    db.notification.groupBy({ by: ["emailStatus"], _count: { _all: true } }),
    db.subject.findMany({
      where: { archived: false },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  // Attempts started per day over the last 30 days (UTC days).
  const perDay = new Map<string, number>();
  for (let i = 29; i >= 0; i--) {
    perDay.set(new Date(now.getTime() - i * DAY_MS).toISOString().slice(0, 10), 0);
  }
  for (const a of attempts30) {
    const key = a.startedAt.toISOString().slice(0, 10);
    if (perDay.has(key)) perDay.set(key, perDay.get(key)! + 1);
  }

  // Best result per student per exam, then aggregate per exam and per subject.
  const best = new Map<string, { examId: string; percentage: number; passed: boolean }>();
  for (const r of results) {
    const key = `${r.examId}:${r.studentId}`;
    const percentage = Number(r.percentage.toString());
    const current = best.get(key);
    if (!current || percentage > current.percentage) {
      best.set(key, { examId: r.examId, percentage, passed: r.passed });
    }
  }
  const byExam = new Map<string, { n: number; sum: number; passed: number }>();
  for (const b of best.values()) {
    const e = byExam.get(b.examId) ?? { n: 0, sum: 0, passed: 0 };
    e.n++;
    e.sum += b.percentage;
    if (b.passed) e.passed++;
    byExam.set(b.examId, e);
  }
  const round1 = (v: number) => Math.round(v * 10) / 10;

  const examRows = exams.map((e) => {
    const stats = byExam.get(e.id);
    return {
      id: e.id,
      title: e.title,
      subjectId: e.subject.id,
      subjectCode: e.subject.code,
      teacher: e.createdBy.name,
      phase: examPhase(e, now),
      startsAt: e.startsAt,
      attempts: e._count.attempts,
      students: stats?.n ?? 0,
      averagePercent: stats ? round1(stats.sum / stats.n) : null,
      passRate: stats ? round1((stats.passed / stats.n) * 100) : null,
    };
  });

  const subjectRows = subjects.map((s) => {
    const own = examRows.filter((e) => e.subjectId === s.id);
    const stats = own.reduce(
      (acc, e) => {
        const x = byExam.get(e.id);
        if (x) {
          acc.n += x.n;
          acc.sum += x.sum;
          acc.passed += x.passed;
        }
        return acc;
      },
      { n: 0, sum: 0, passed: 0 },
    );
    return {
      ...s,
      exams: own.length,
      attempts: own.reduce((n, e) => n + e.attempts, 0),
      results: stats.n,
      averagePercent: stats.n ? round1(stats.sum / stats.n) : null,
      passRate: stats.n ? round1((stats.passed / stats.n) * 100) : null,
    };
  });

  const email = Object.fromEntries(
    emailStats.map((s) => [s.emailStatus, s._count._all]),
  ) as Partial<Record<"PENDING" | "SENT" | "FAILED" | "SKIPPED", number>>;

  return {
    totals: {
      exams: exams.length,
      published: exams.filter((e) => e.status === "PUBLISHED").length,
      attempts30: attempts30.length,
      results: best.size,
    },
    attemptsPerDay: [...perDay.entries()].map(([day, count]) => ({ day, count })),
    subjects: subjectRows,
    exams: examRows,
    email: {
      sent: email.SENT ?? 0,
      failed: email.FAILED ?? 0,
      pending: email.PENDING ?? 0,
      skipped: email.SKIPPED ?? 0,
    },
  };
}

export type PlatformReport = Awaited<ReturnType<typeof getPlatformReport>>;
