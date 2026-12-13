import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { acceptsWrites } from "@/lib/domain/timing";
import { parseQuestionSnapshot } from "@/lib/exams/snapshot";
import {
  MAX_PHOTOS_PER_ANSWER,
  toAnswerPhotoView,
  type AnswerPhotoView,
} from "@/lib/images/answer-photo-view";
import type { ProcessedQuestionImage } from "@/lib/images/question-image";
import type { CurrentUser } from "@/lib/rbac/access";
import { canViewAnswerPhoto } from "@/lib/results/answer-photo-access";
import { db as defaultDb } from "@/lib/server/db";
import { lockAttempt } from "./locks";

/**
 * Photos of handwritten answers. A student adds or removes them only on a written (ESSAY)
 * question of their own attempt, while it is in progress (same deadline + grace as autosave).
 * Both run under the attempt row lock, so they never interleave with submitting or grading.
 * The DB client is passed in (tests and routes share the code).
 */
type Db = PrismaClient;

export type PhotoChangeOutcome =
  | { status: "OK"; photo: AnswerPhotoView | null }
  | { status: "NOT_FOUND" | "CLOSED" | "NOT_WRITTEN" | "TOO_MANY" };

type Target = { attemptId: string; answerId: string; studentId: string; now: Date };

export async function addAnswerPhoto(
  db: Db,
  target: Target & { image: ProcessedQuestionImage },
): Promise<PhotoChangeOutcome> {
  const { attemptId, answerId, studentId, now, image } = target;
  return db.$transaction(async (tx) => {
    const attempt = await lockAttempt(tx, attemptId);
    if (!attempt || attempt.studentId !== studentId) return { status: "NOT_FOUND" as const };
    if (attempt.status !== "IN_PROGRESS" || !acceptsWrites(attempt.deadlineAt, now)) {
      return { status: "CLOSED" as const };
    }
    const answer = await tx.answer.findFirst({
      where: { id: answerId, attemptId },
      select: {
        examQuestion: { select: { snapshot: true } },
        _count: { select: { photos: true } },
      },
    });
    if (!answer) return { status: "NOT_FOUND" as const };
    if (parseQuestionSnapshot(answer.examQuestion.snapshot).type !== "ESSAY") {
      return { status: "NOT_WRITTEN" as const };
    }
    if (answer._count.photos >= MAX_PHOTOS_PER_ANSWER) {
      return { status: "TOO_MANY" as const };
    }
    const photo = await tx.answerPhoto.create({
      data: {
        answerId,
        data: new Uint8Array(image.data),
        width: image.width,
        height: image.height,
        sizeBytes: image.sizeBytes,
      },
      select: { id: true, width: true, height: true },
    });
    return { status: "OK" as const, photo: toAnswerPhotoView(photo) };
  });
}

export async function removeAnswerPhoto(
  db: Db,
  target: Target & { photoId: string },
): Promise<PhotoChangeOutcome> {
  const { attemptId, answerId, studentId, now, photoId } = target;
  return db.$transaction(async (tx) => {
    const attempt = await lockAttempt(tx, attemptId);
    if (!attempt || attempt.studentId !== studentId) return { status: "NOT_FOUND" as const };
    if (attempt.status !== "IN_PROGRESS" || !acceptsWrites(attempt.deadlineAt, now)) {
      return { status: "CLOSED" as const };
    }
    const { count } = await tx.answerPhoto.deleteMany({
      where: { id: photoId, answerId, answer: { attemptId } },
    });
    return count === 0 ? { status: "NOT_FOUND" as const } : { status: "OK" as const, photo: null };
  });
}

/** The photo bytes, or null when it does not exist or the viewer may not see it (same answer). */
export async function loadAnswerPhoto(viewer: CurrentUser, photoId: string, db: Db = defaultDb) {
  const photo = await db.answerPhoto.findUnique({
    where: { id: photoId },
    select: {
      data: true,
      mimeType: true,
      sizeBytes: true,
      answer: {
        select: {
          attempt: { select: { studentId: true, exam: { select: { createdById: true } } } },
        },
      },
    },
  });
  if (!photo) return null;
  const { attempt } = photo.answer;
  const allowed = canViewAnswerPhoto(viewer.role, {
    ownAttempt: attempt.studentId === viewer.id,
    ownExam: attempt.exam.createdById === viewer.id,
  });
  return allowed
    ? { data: photo.data, mimeType: photo.mimeType, sizeBytes: photo.sizeBytes }
    : null;
}
