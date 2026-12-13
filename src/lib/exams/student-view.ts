import { toAnswerPhotoView, type AnswerPhotoView } from "@/lib/images/answer-photo-view";
import { toQuestionImageView, type QuestionImageView } from "@/lib/images/question-image-view";
import type { QuestionType } from "@/lib/questions/constants";
import { displayOrder, keyFor, responseToKeys } from "./option-keys";
import { parseStoredResponse, type StoredResponse } from "./responses";
import type { QuestionSnapshot } from "./snapshot";

/**
 * The ONLY shape in which a question leaves the server during an exam. It is built field by
 * field (an allow-list), so the answer key — isCorrect, accepted answers, the numeric answer,
 * tolerance and explanation — can never be sent to the browser by accident. Options carry
 * opaque per-attempt keys ("k0", "k1", …) instead of real ids.
 */
export type StudentQuestion = {
  answerId: string;
  position: number;
  type: QuestionType;
  stem: string;
  /** Picture shown with the question; loaded through the access-checked route. */
  image: QuestionImageView | null;
  marks: string;
  options: Array<{ id: string; text: string }>;
  response: StoredResponse | null;
  flagged: boolean;
  revision: number;
  timeSpentMs: number;
  /** The student's own photos of handwritten pages (written answers). */
  photos: AnswerPhotoView[];
};

export type AnswerRow = {
  id: string;
  position: number;
  optionOrder: readonly string[];
  response: unknown;
  flagged: boolean;
  revision: number;
  timeSpentMs: number;
  photos?: ReadonlyArray<{ id: string; width: number; height: number }>;
};

export function toStudentQuestion(
  snapshot: QuestionSnapshot,
  answer: AnswerRow,
  marks: string,
): StudentQuestion {
  const textById = new Map(snapshot.options.map((o) => [o.id, o.text]));
  const order = displayOrder(
    answer.optionOrder,
    snapshot.options.map((o) => o.id),
  );
  return {
    answerId: answer.id,
    position: answer.position,
    type: snapshot.type,
    stem: snapshot.stem,
    image: toQuestionImageView(snapshot.image),
    marks,
    options: order.map((id, index) => ({ id: keyFor(index), text: textById.get(id) ?? "" })),
    response: responseToKeys(parseStoredResponse(answer.response), order),
    flagged: answer.flagged,
    revision: answer.revision,
    timeSpentMs: answer.timeSpentMs,
    photos: (answer.photos ?? []).map(toAnswerPhotoView),
  };
}
