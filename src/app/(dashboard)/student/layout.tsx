import { Area } from "@/components/layout/area";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <Area name="student">{children}</Area>;
}
