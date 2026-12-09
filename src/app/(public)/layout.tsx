import { Area } from "@/components/layout/area";
import { Brand } from "@/components/layout/brand";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <Area name="public" className="flex min-h-dvh flex-col [background-image:var(--area-hero)]">
      <header className="px-4 py-4 sm:px-6">
        <Brand />
      </header>
      <main
        id="main"
        className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0"
      >
        {children}
      </main>
    </Area>
  );
}
