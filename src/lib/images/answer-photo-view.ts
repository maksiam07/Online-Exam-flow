/**
 * Browser-safe helpers for students' answer photos (no sharp here). Photos are served only by
 * the access-checked route GET /api/answer-photos/[photoId].
 */
/** Photos a student may attach to one written answer (also enforced by the server). */
export const MAX_PHOTOS_PER_ANSWER = 6;

export type AnswerPhotoView = { id: string; src: string; width: number; height: number };

export function answerPhotoSrc(id: string): string {
  return `/api/answer-photos/${encodeURIComponent(id)}`;
}

export function toAnswerPhotoView(photo: {
  id: string;
  width: number;
  height: number;
}): AnswerPhotoView {
  return { id: photo.id, src: answerPhotoSrc(photo.id), width: photo.width, height: photo.height };
}
