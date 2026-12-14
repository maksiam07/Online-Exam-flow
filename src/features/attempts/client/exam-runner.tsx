"use client";

import {
  AlertTriangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloudOffIcon,
  CloudUploadIcon,
  FlagIcon,
  Loader2Icon,
  MaximizeIcon,
  CheckIcon,
  ListIcon,
  SendIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QuestionImage } from "@/components/question-image";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsClient } from "@/hooks/use-is-client";
import { formatCountdown } from "@/lib/domain/timing";
import { isAnswered } from "@/lib/exams/responses";
import type { StudentQuestion } from "@/lib/exams/student-view";
import type { AnswerPhotoView } from "@/lib/images/answer-photo-view";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import { cn } from "@/lib/utils";
import { AnswerPhotoUpload } from "./answer-photo-upload";
import { QuestionInput } from "./question-input";
import { QuestionNavigator } from "./question-navigator";
import { useAutosave, type SaveStatus } from "./use-autosave";
import { useProctoring } from "./use-proctoring";
import { useServerClock } from "./use-server-clock";
import { useTimeTracking } from "./use-time-tracking";

type Props = {
  attemptId: string;
  examId: string;
  examTitle: string;
  deadlineAt: string;
  serverNow: string;
  requireFullscreen: boolean;
  questions: StudentQuestion[];
};

/** The exam depends on the browser's clock and storage, so it renders only on the client. */
export function ExamRunner(props: Props) {
  const isClient = useIsClient();
  if (!isClient) {
    return (
      <div
        className="mx-auto flex max-w-3xl flex-col gap-4 p-6"
        aria-busy="true"
        aria-label="Loading exam"
      >
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  return <Runner {...props} />;
}

const WARNINGS = [
  { ms: 5 * 60_000, text: "5 minutes left." },
  { ms: 60_000, text: "1 minute left. Your answers are submitted automatically when time is up." },
];

function Runner({
  attemptId,
  examId,
  examTitle,
  deadlineAt,
  serverNow,
  requireFullscreen,
  questions,
}: Props) {
  const router = useRouter();
  const deadline = Date.parse(deadlineAt);
  const lobby = `/student/exams/${examId}`;
  const [index, setIndex] = useState(0);
  const current = questions[index]!;
  const answerIds = questions.map((q) => q.answerId);

  const clock = useServerClock(serverNow);
  const getTimeSpent = useTimeTracking(
    current.answerId,
    Object.fromEntries(questions.map((q) => [q.answerId, q.timeSpentMs])),
  );

  const [phase, setPhase] = useState<"running" | "submitting" | "timeup">("running");
  const finished = useRef(false);
  // Set for the whole submit flow, so the 250 ms timer cannot start a second submission and a
  // late "attempt closed" reply from autosave cannot race the submit's own redirect.
  const submitting = useRef(false);

  const goToLobby = useCallback(
    (submittedId?: string) =>
      router.replace(submittedId ? `${lobby}?submitted=${submittedId}` : lobby),
    [lobby, router],
  );

  const onClosed = useCallback(() => {
    if (finished.current || submitting.current) return;
    finished.current = true;
    toast.info("This attempt has already been closed.");
    goToLobby(attemptId);
  }, [attemptId, goToLobby]);

  const autosave = useAutosave({
    attemptId,
    questions,
    getTimeSpent,
    onServerTime: clock.sync,
    onClosed,
  });
  const { answers, setAnswer, flushAll, pause, resume, clearLocal } = autosave;

  // Photos of handwritten pages are stored by their own requests; kept here for "answered".
  const [photos, setPhotos] = useState<Record<string, AnswerPhotoView[]>>(() =>
    Object.fromEntries(questions.map((q) => [q.answerId, q.photos])),
  );
  const withPhotos = new Set(answerIds.filter((id) => (photos[id]?.length ?? 0) > 0));

  // ── Submission ─────────────────────────────────────────────────────────
  const submit = useCallback(
    async (auto: boolean) => {
      if (finished.current || submitting.current) return;
      submitting.current = true;
      setPhase(auto ? "timeup" : "submitting");
      await flushAll(auto ? 4000 : 8000);
      pause();
      for (let attempt = 0; attempt < 30 && !finished.current; attempt++) {
        try {
          const res = await fetch(`/api/attempts/${attemptId}/submit`, { method: "POST" });
          if (res.ok) {
            const json = (await res.json()) as { redirectTo: string };
            finished.current = true;
            clearLocal();
            router.replace(json.redirectTo);
            return;
          }
          if (res.status === 404 || res.status === 401 || res.status === 403) break;
        } catch {
          // Offline: keep trying. The server closes the attempt at the deadline regardless.
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
      if (!finished.current && !auto) {
        submitting.current = false;
        resume();
        setPhase("running");
        toast.error("Could not reach the server to submit. Check your connection and try again.");
      }
    },
    [attemptId, clearLocal, flushAll, pause, resume, router],
  );

  // ── Timer ──────────────────────────────────────────────────────────────
  // null until the first tick (the clock may only be read outside render).
  const [remaining, setRemaining] = useState<number | null>(null);
  const warned = useRef(new Set<number>());
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, deadline - clock.now());
      setRemaining((prev) =>
        prev !== null && Math.ceil(prev / 1000) === Math.ceil(left / 1000) ? prev : left,
      );
      for (const w of WARNINGS) {
        if (left <= w.ms && left > 0 && !warned.current.has(w.ms)) {
          warned.current.add(w.ms);
          toast.warning(w.text);
          setAnnouncement(w.text);
        }
      }
      if (left <= 0 && !finished.current) void submit(true);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [clock, deadline, submit]);

  // Re-sync the clock (and detect a closed attempt) whenever the tab comes back.
  useEffect(() => {
    const sync = async () => {
      if (document.visibilityState !== "visible" || finished.current) return;
      const sentAt = Date.now();
      try {
        const res = await fetch(`/api/attempts/${attemptId}/state`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { status: string; serverNow: string };
        clock.sync(sentAt, Date.now(), json.serverNow);
        if (json.status !== "IN_PROGRESS") onClosed();
      } catch {
        /* offline — the local estimate keeps running */
      }
    };
    void sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [attemptId, clock, onClosed]);

  // ── Proctoring ─────────────────────────────────────────────────────────
  const [away, setAway] = useState<{ count: number; seconds: number; fullscreen: boolean } | null>(
    null,
  );
  const awayCount = useRef(0);
  const onAway = useCallback(
    (e: { type: string; awayMs: number }) => {
      awayCount.current += 1;
      setAway({
        count: awayCount.current,
        seconds: Math.round(e.awayMs / 1000),
        fullscreen: e.type === "FULLSCREEN_EXIT",
      });
    },
    [setAway],
  );
  const { isFullscreen, enterFullscreen } = useProctoring({
    attemptId,
    requireFullscreen,
    currentPosition: index,
    onAway,
  });

  // ── Navigation ─────────────────────────────────────────────────────────
  const heading = useRef<HTMLHeadingElement>(null);
  const [navOpen, setNavOpen] = useState(false);
  const go = (next: number) => {
    setIndex(Math.min(Math.max(next, 0), questions.length - 1));
    setNavOpen(false);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => heading.current?.focus());
  };

  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const unanswered = answerIds.filter(
    (id) => !isAnswered(answers[id]?.response ?? null) && !withPhotos.has(id),
  ).length;
  const flagged = answerIds.filter((id) => answers[id]?.flagged).length;
  const local = answers[current.answerId]!;
  const lowTime = remaining !== null && remaining <= 5 * 60_000;
  const criticalTime = remaining !== null && remaining <= 60_000;
  const timeText = remaining === null ? "--:--" : formatCountdown(remaining);

  const navigator = (
    <QuestionNavigator
      answerIds={answerIds}
      answers={answers}
      withPhotos={withPhotos}
      current={index}
      onSelect={go}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <p className="min-w-0 flex-1 truncate font-medium" title={examTitle}>
            {examTitle}
          </p>
          <SaveIndicator status={autosave.status} />
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-base font-semibold tabular-nums",
              criticalTime
                ? "bg-destructive text-white"
                : lowTime
                  ? "bg-amber-500/15 text-amber-900 dark:text-amber-200"
                  : "bg-muted",
            )}
            role="timer"
            aria-label={`Time remaining ${timeText}`}
          >
            {timeText}
          </div>
          <Button onClick={() => setConfirmSubmit(true)} disabled={phase !== "running"} size="sm">
            <SendIcon aria-hidden /> Submit
          </Button>
        </div>
        <p className="sr-only" aria-live="assertive">
          {announcement}
        </p>
      </header>

      {requireFullscreen && !isFullscreen ? (
        <div className="border-b bg-amber-500/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-2 text-sm">
            <AlertTriangleIcon className="size-4 text-amber-700" aria-hidden />
            <span className="flex-1">
              This exam asks you to stay in fullscreen. Leaving fullscreen is recorded.
            </span>
            <Button size="sm" variant="outline" onClick={() => void enterFullscreen()}>
              <MaximizeIcon aria-hidden /> Enter fullscreen
            </Button>
          </div>
        </div>
      ) : null}

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <main id="main" className="flex min-w-0 flex-col gap-4">
          <article
            className="rounded-xl border bg-card p-5 sm:p-6"
            aria-labelledby="question-heading"
          >
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h1
                id="question-heading"
                ref={heading}
                tabIndex={-1}
                className="text-sm font-medium text-muted-foreground outline-none"
              >
                Question {index + 1} of {questions.length}
              </h1>
              <span className="text-xs text-muted-foreground">
                · {QUESTION_TYPE_LABEL[current.type]} · {current.marks}{" "}
                {current.marks === "1" ? "mark" : "marks"}
              </span>
              <Button
                variant={local.flagged ? "secondary" : "ghost"}
                size="sm"
                className="ml-auto"
                aria-pressed={local.flagged}
                onClick={() => setAnswer(current.answerId, { flagged: !local.flagged })}
              >
                <FlagIcon
                  className={local.flagged ? "fill-amber-500 text-amber-600" : undefined}
                  aria-hidden
                />
                {local.flagged ? "Flagged" : "Flag for review"}
              </Button>
            </div>
            <p className="mb-6 text-lg leading-relaxed whitespace-pre-wrap">{current.stem}</p>
            {current.image ? <QuestionImage image={current.image} className="mb-6" eager /> : null}
            <QuestionInput
              key={current.answerId}
              question={current}
              response={local.response}
              onChange={(response) => setAnswer(current.answerId, { response })}
            />
            {current.type === "ESSAY" ? (
              <div className="mt-4 border-t pt-4">
                <AnswerPhotoUpload
                  key={current.answerId}
                  attemptId={attemptId}
                  answerId={current.answerId}
                  photos={photos[current.answerId] ?? []}
                  onPhotosChange={(list) =>
                    setPhotos((prev) => ({ ...prev, [current.answerId]: list }))
                  }
                />
              </div>
            ) : null}
          </article>

          {/* Phones: "Previous" becomes an icon and the row may wrap, so nothing is cut off. */}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
              <ChevronLeftIcon aria-hidden /> <span className="max-sm:sr-only">Previous</span>
            </Button>
            <Sheet open={navOpen} onOpenChange={setNavOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" className="lg:hidden">
                  <ListIcon aria-hidden /> Questions
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Questions</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">{navigator}</div>
              </SheetContent>
            </Sheet>
            <div className="flex-1" />
            {index < questions.length - 1 ? (
              <Button onClick={() => go(index + 1)}>
                Next <ChevronRightIcon aria-hidden />
              </Button>
            ) : (
              <Button onClick={() => setConfirmSubmit(true)} disabled={phase !== "running"}>
                <SendIcon aria-hidden /> Review and submit
              </Button>
            )}
          </div>
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-20 rounded-xl border bg-card p-4">{navigator}</div>
        </aside>
      </div>

      <AlertDialog
        open={confirmSubmit}
        onOpenChange={(open) => phase === "running" && setConfirmSubmit(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit your exam?</AlertDialogTitle>
            <AlertDialogDescription>
              You cannot change your answers after submitting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="flex flex-col gap-1 text-sm">
            <li>
              <span className="font-medium tabular-nums">{questions.length - unanswered}</span> of{" "}
              {questions.length} questions answered
            </li>
            {unanswered > 0 ? (
              <li className="text-amber-800 dark:text-amber-300">
                {unanswered} unanswered — they score 0.
              </li>
            ) : null}
            {flagged > 0 ? (
              <li className="text-amber-800 dark:text-amber-300">
                {flagged} still flagged for review.
              </li>
            ) : null}
            <li className="text-muted-foreground">Time left: {timeText}</li>
          </ul>
          <AlertDialogFooter>
            <Button
              variant="ghost"
              onClick={() => setConfirmSubmit(false)}
              disabled={phase !== "running"}
            >
              Keep working
            </Button>
            <Button onClick={() => void submit(false)} disabled={phase !== "running"}>
              {phase === "submitting" ? (
                <Loader2Icon className="animate-spin" aria-hidden />
              ) : (
                <SendIcon aria-hidden />
              )}
              {phase === "submitting" ? "Submitting…" : "Submit now"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={away !== null && phase === "running"}
        onOpenChange={(open) => !open && setAway(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="size-5 text-amber-600" aria-hidden />
              {away?.fullscreen ? "You left fullscreen" : "You left the exam"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {away?.fullscreen
                ? "Leaving fullscreen is recorded and shown to your teacher."
                : `You were away for about ${away?.seconds ?? 0} seconds. Leaving the exam is recorded and shown to your teacher.`}{" "}
              This happened {away?.count ?? 0} time{away?.count === 1 ? "" : "s"} during this
              attempt. Your answers are safe and the timer kept running.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {away?.fullscreen ? (
              <AlertDialogAction
                onClick={() => {
                  void enterFullscreen();
                  setAway(null);
                }}
              >
                <MaximizeIcon aria-hidden /> Back to fullscreen
              </AlertDialogAction>
            ) : (
              <AlertDialogAction onClick={() => setAway(null)}>Back to the exam</AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {phase === "timeup" ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="timeup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-6"
        >
          <div className="max-w-sm text-center">
            <Loader2Icon className="mx-auto mb-4 size-8 animate-spin text-primary" aria-hidden />
            <h2 id="timeup-title" className="text-xl font-semibold">
              Time is up
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Submitting your answers… If you are offline, everything saved before the deadline is
              submitted automatically.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const map = {
    saved: { icon: CheckIcon, text: "Saved", className: "text-muted-foreground" },
    saving: { icon: CloudUploadIcon, text: "Saving…", className: "text-muted-foreground" },
    offline: {
      icon: CloudOffIcon,
      text: "Offline — saved on this device",
      className: "text-amber-700 dark:text-amber-300",
    },
    error: {
      icon: CloudOffIcon,
      text: "Retrying save…",
      className: "text-amber-700 dark:text-amber-300",
    },
  } as const;
  const { icon: Icon, text, className } = map[status];
  return (
    <span
      className={cn("hidden items-center gap-1 text-xs sm:flex", className)}
      role="status"
      aria-live="polite"
    >
      <Icon className="size-3.5" aria-hidden />
      {text}
    </span>
  );
}
