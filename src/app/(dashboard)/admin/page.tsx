import {
  BookOpenIcon,
  ClipboardListIcon,
  GraduationCapIcon,
  MailWarningIcon,
  PlayIcon,
  PresentationIcon,
  SendIcon,
  UsersRoundIcon,
} from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAdminOverview } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/rbac/guards";
import { ROLE_LABEL } from "@/lib/rbac/permissions";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverviewPage() {
  const user = await requireRole("ADMIN");
  const overview = await getAdminOverview(new Date());

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="Platform-wide overview."
      />

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Students" value={overview.students} icon={GraduationCapIcon} />
        <StatCard label="Teachers" value={overview.teachers} icon={PresentationIcon} />
        <StatCard label="Subjects" value={overview.subjects} icon={BookOpenIcon} />
        <StatCard label="Groups" value={overview.groups} icon={UsersRoundIcon} />
        <StatCard
          label="Unverified accounts"
          value={overview.pendingVerification}
          hint="Waiting for email confirmation"
          icon={MailWarningIcon}
        />
      </section>

      <section aria-label="Activity" className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Exams open now" value={overview.openExams} icon={ClipboardListIcon} />
        <StatCard
          label="Attempts this week"
          value={overview.attemptsThisWeek}
          hint="Started in the last 7 days"
          icon={PlayIcon}
        />
        <StatCard
          label="Failed emails"
          value={overview.failedEmails}
          hint="Retried by the daily job for 3 days"
          icon={SendIcon}
        />
      </section>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>
            <h2>Newest accounts</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.recentUsers.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {u.name}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{ROLE_LABEL[u.role.name]}</Badge>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    <LocalTime iso={u.createdAt.toISOString()} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
