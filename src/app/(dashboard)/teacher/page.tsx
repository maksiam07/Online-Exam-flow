import { BookOpenIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTeacherOverview } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Teacher overview" };

export default async function TeacherOverviewPage() {
  const user = await requireRole("TEACHER");
  const { subjects, groups } = await getTeacherOverview(user.id);

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="Your subjects and classes at a glance."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="subjects-heading">
          <h2 id="subjects-heading" className="mb-3 text-lg font-medium">
            Subjects you teach
          </h2>
          {subjects.length === 0 ? (
            <EmptyState
              icon={BookOpenIcon}
              title="No subjects yet"
              description="An administrator assigns subjects to teachers. Ask them to add you to a subject."
            />
          ) : (
            <ul className="grid gap-3">
              {subjects.map((s) => (
                <li key={s.id}>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Badge variant="outline">{s.code}</Badge>
                        {s.name}
                      </CardTitle>
                      <CardDescription>{s._count.topics} topics</CardDescription>
                    </CardHeader>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="groups-heading">
          <h2 id="groups-heading" className="mb-3 text-lg font-medium">
            Your classes
          </h2>
          {groups.length === 0 ? (
            <EmptyState
              icon={UsersRoundIcon}
              title="No classes yet"
              description="Classes you create appear here."
            />
          ) : (
            <Card>
              <CardContent>
                <ul className="divide-y">
                  {groups.map((g) => (
                    <li
                      key={g.id}
                      className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                    >
                      <span className="font-medium">{g.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {g.code} · {g._count.members} students
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
