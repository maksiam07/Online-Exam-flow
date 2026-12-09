import { Area } from "@/components/layout/area";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Area name="admin">{children}</Area>;
}
