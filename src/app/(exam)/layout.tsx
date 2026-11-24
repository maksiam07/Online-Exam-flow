/** Distraction-free layout for taking an exam: no sidebar, no site navigation. */
export default function ExamLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh">{children}</div>;
}
