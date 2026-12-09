import "server-only";
import { canViewQuestionImage, type ImageAccessFacts } from "@/lib/questions/image-access";
import { visibleBanksWhere } from "@/lib/questions/access";
import type { RoleName } from "@/lib/rbac/permissions";
import { db } from "@/lib/server/db";

type Viewer = { id: string; role: RoleName };

async function factsFor(viewer: Viewer, imageId: string, uploadedById: string) {
  const facts: ImageAccessFacts = {
    uploadedByUser: uploadedById === viewer.id,
    inVisibleBank: false,
    inOwnExam: false,
    inOwnAttempt: false,
  };
  if (viewer.role === "TEACHER" && !facts.uploadedByUser) {
    const [inBank, inExam] = await Promise.all([
      db.question.findFirst({
        where: { imageId, bank: visibleBanksWhere(viewer) },
        select: { id: true },
      }),
      db.examQuestion.findFirst({
        where: { imageId, exam: { createdById: viewer.id } },
        select: { id: true },
      }),
    ]);
    facts.inVisibleBank = inBank !== null;
    facts.inOwnExam = inExam !== null;
  }
  if (viewer.role === "STUDENT") {
    const answer = await db.answer.findFirst({
      where: { attempt: { studentId: viewer.id }, examQuestion: { imageId } },
      select: { id: true },
    });
    facts.inOwnAttempt = answer !== null;
  }
  return facts;
}

/**
 * The stored picture if this person may see it, otherwise null (callers answer 404 either way,
 * so a forbidden picture is indistinguishable from a missing one). The bytes are read only
 * after the access check passes.
 */
export async function loadQuestionImage(viewer: Viewer, imageId: string) {
  const meta = await db.questionImage.findUnique({
    where: { id: imageId },
    select: { id: true, uploadedById: true },
  });
  if (!meta) return null;
  if (!canViewQuestionImage(viewer.role, await factsFor(viewer, imageId, meta.uploadedById))) {
    return null;
  }
  return db.questionImage.findUnique({
    where: { id: imageId },
    select: { data: true, mimeType: true, sizeBytes: true },
  });
}

/**
 * A teacher may attach a picture they uploaded, or keep the one the question already has (it
 * may have been uploaded by a colleague who shares the bank).
 */
export async function canAttachImage(
  teacherId: string,
  imageId: string,
  currentImageId: string | null,
): Promise<boolean> {
  if (imageId === currentImageId) return true;
  const image = await db.questionImage.findUnique({
    where: { id: imageId },
    select: { uploadedById: true },
  });
  return image?.uploadedById === teacherId;
}

/**
 * Deletes pictures that no question and no exam snapshot uses, once they are a day old (so an
 * upload in an editor that has not been saved yet survives). Called by the daily job.
 */
export async function deleteUnusedQuestionImages(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const { count } = await db.questionImage.deleteMany({
    where: { createdAt: { lt: cutoff }, questions: { none: {} }, examQuestions: { none: {} } },
  });
  return count;
}
