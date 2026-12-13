import { isAnswered, outcomeFor, type GradeOutcome } from "@/lib/domain/grading";
import { toAnswerPhotoView, type AnswerPhotoView } from "@/lib/images/answer-photo-view";
import { toQuestionImageView, type QuestionImageView } from "@/lib/images/question-image-view";
import { marksToCents } from "@/lib/domain/marks";
import { displayOrder } from "@/lib/exams/option-keys";
import { parseStoredResponse } from "@/lib/exams/responses";
import type { QuestionSnapshot } from "@/lib/exams/snapshot";
import type { QuestionType } from "@/lib/questions/constants";

/**
 * One question of a finished attempt, as shown on a result page. Built field by field (an
 * allow-list): correctness flags, accepted answers, the numeric key and the explanation are
 * only copied when `answerKey` is granted (see `reviewAccess`).
 */
export type ReviewOption = {
  text: string;
  selected: boolean;
  /** Present only with the answer key. */
  correct?: boolean;
};

export type ReviewAnswerKey = {
  acceptedAnswers: string[];
  numericAnswer: string | null;
  tolerance: string | null;
  explanation: string | null;
};

export type ReviewItem = {
  answerId: string;
  position: number;
  type: QuestionType;
  stem: string;
  image: QuestionImageView | null;
  marks: string;
  /** null while an essay waits for a teacher. */
  awarded: string | null;
  outcome: GradeOutcome;
  /** Choice questions, in the order this student saw them. */
  options: ReviewOption[];
  /** Text and numeric answers, as typed. */
  responseText: string | null;
  /** Photos of handwritten pages (written answers). */
  photos: AnswerPhotoView[];
  feedback: string | null;
  /** Present only with the answer key. */
  key?: ReviewAnswerKey;
};

export type ReviewAnswerRow = {
  id: string;
  position: number;
  optionOrder: readonly string[];
  response: unknown;
  gradingStatus: "UNGRADED" | "AUTO" | "PENDING_MANUAL" | "MANUAL";
  /** Decimal string, or null when not graded yet. */
  awardedMarks: string | null;
  feedback: string | null;
  /** Photos of handwritten pages, oldest first; omitted = none. */
  photos?: ReadonlyArray<{ id: string; width: number; height: number }>;
};

export function toReviewItem(
  snapshot: QuestionSnapshot,
  answer: ReviewAnswerRow,
  marks: string,
  access: { answerKey: boolean },
): ReviewItem {
  const response = parseStoredResponse(answer.response);
  const selected = new Set(response?.kind === "choice" ? response.optionIds : []);
  const byId = new Map(snapshot.options.map((o) => [o.id, o]));
  const order = displayOrder(
    answer.optionOrder,
    snapshot.options.map((o) => o.id),
  );

  const options: ReviewOption[] = order.flatMap((id) => {
    const option = byId.get(id);
    if (!option) return [];
    const item: ReviewOption = { text: option.text, selected: selected.has(id) };
    if (access.answerKey) item.correct = option.isCorrect;
    return [item];
  });

  const item: ReviewItem = {
    answerId: answer.id,
    position: answer.position,
    type: snapshot.type,
    stem: snapshot.stem,
    image: toQuestionImageView(snapshot.image),
    marks,
    awarded: answer.awardedMarks,
    outcome: outcomeFor({
      answered: isAnswered(response, { photoCount: answer.photos?.length ?? 0 }),
      gradingStatus: answer.gradingStatus,
      awardedCents: answer.awardedMarks === null ? null : marksToCents(answer.awardedMarks),
      marksCents: marksToCents(marks),
    }),
    options,
    responseText:
      response?.kind === "text"
        ? response.text
        : response?.kind === "number"
          ? response.value
          : null,
    photos: (answer.photos ?? []).map(toAnswerPhotoView),
    feedback: answer.feedback,
  };
  if (access.answerKey) {
    item.key = {
      acceptedAnswers: [...snapshot.acceptedAnswers],
      numericAnswer: snapshot.numericAnswer,
      tolerance: snapshot.tolerance,
      explanation: snapshot.explanation,
    };
  }
  return item;
}
