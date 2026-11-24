import { CalendarClockIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { getStudentOverview } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "My exams" };

export default async function StudentHomePage() {
  const user = await requireRole("STUDENT");
  const { groups } = await getStudentOverview(user.id);

  return (
    <>
      <PageHeader
        title={`Hi, ${user.name.split(" ")[0]}`}
        description={
          groups.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              Your classes:
              {groups.map((g) => (
                <Badge key={g.id} variant="secondary">
                  {g.name}
                </Badge>
              ))}
            </span>
          ) : (
            "You are not in a class yet. Your teacher will add you."
          )
        }
      />

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="mb-3 text-lg font-medium">
          Open and upcoming exams
        </h2>
        <EmptyState
          icon={CalendarClockIcon}
          title="No exams assigned yet"
          description="When a teacher assigns you an exam it will show up here, with its date and time."
        />
      </section>
    </>
  );
}
