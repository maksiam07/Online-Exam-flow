import { Area } from "@/components/layout/area";

/** Distraction-free layout for taking an exam: no sidebar, no site navigation, calm colours. */
export default function ExamLayout({ children }: { children: React.ReactNode }) {
  return (
    <Area name="exam" className="min-h-dvh">
      {children}
    </Area>
  );
}
