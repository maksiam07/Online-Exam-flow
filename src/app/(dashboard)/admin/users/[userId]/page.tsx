import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AccountActions, TeacherSubjectsForm } from "@/features/admin/components/user-admin-panel";
import { getUserDetail } from "@/features/admin/queries";
import { canChangeRole } from "@/lib/admin/user-policy";
import { requireRole } from "@/lib/rbac/guards";
import { ROLE_LABEL } from "@/lib/rbac/permissions";

export const metadata: Metadata = { title: "User" };

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[userId]">) {
  const admin = await requireRole("ADMIN");
  const { userId } = await params;
  const data = await getUserDetail(userId);
  if (!data) notFound();
  const { user, activity, activeAdmins, subjects, recent } = data;
  const target = {
    id: user.id,
    role: user.role.name,
    status: user.status,
    hasActivity: activity.any,
  };
  // Ask the policy with a different role to learn whether role changes are possible at all.
  const probe = canChangeRole({
    actorId: admin.id,
    target,
    newRole: user.role.name === "STUDENT" ? "TEACHER" : "STUDENT",
    activeAdmins,
  });

  const facts: [string, number][] = [
    ["Exams created", activity.exams],
    ["Question banks", activity.banks],
    ["Batches created", activity.groupsCreated],
    ["Exam attempts", activity.attempts],
    ["Batch memberships", activity.memberships],
  ];

  return (
    <>
      <PageHeader
        title={user.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Users
            </Link>
            <span className="break-all">{user.email}</span>
            <Badge variant="secondary">{ROLE_LABEL[user.role.name]}</Badge>
            {user.status === "SUSPENDED" ? <Badge variant="destructive">Suspended</Badge> : null}
            {!user.emailVerifiedAt ? <Badge variant="outline">Email not confirmed</Badge> : null}
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Access</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AccountActions
              userId={user.id}
              name={user.name}
              role={user.role.name}
              suspended={user.status === "SUSPENDED"}
              hasLoggedIn={user.lastLoginAt !== null}
              isSelf={user.id === admin.id}
              roleLockedReason={
                !probe.ok &&
                user.id !== admin.id &&
                probe.reason !== "The account already has this role."
                  ? probe.reason
                  : null
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Account</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[10rem_1fr] gap-2 text-sm">
              <dt className="text-muted-foreground">Joined</dt>
              <dd>
                <LocalTime
                  iso={user.createdAt.toISOString()}
                  dateStyle="medium"
                  timeStyle="short"
                />
              </dd>
              <dt className="text-muted-foreground">Last sign-in</dt>
              <dd>
                {user.lastLoginAt ? (
                  <LocalTime
                    iso={user.lastLoginAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />
                ) : (
                  "Never"
                )}
              </dd>
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        {user.role.name === "TEACHER" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Classes taught</h2>
              </CardTitle>
              <CardDescription>
                A teacher can work only after you tick at least one class here; they create exams
                only for these classes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TeacherSubjectsForm userId={user.id} subjects={subjects} initial={user.subjectIds} />
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Recent activity</h2>
            </CardTitle>
            <CardDescription>
              <Link
                href={`/admin/audit-log?entity=${user.id}`}
                className="underline-offset-4 hover:underline"
              >
                Changes to this account in the audit log
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <ol className="flex flex-col gap-2 text-sm">
                {recent.map((e) => (
                  <li key={e.id} className="flex flex-wrap justify-between gap-x-3">
                    <span>
                      <code className="text-xs">{e.action}</code>
                      {e.actor && e.actor.name !== user.name ? (
                        <span className="text-muted-foreground"> by {e.actor.name}</span>
                      ) : null}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <LocalTime
                        iso={e.createdAt.toISOString()}
                        dateStyle="medium"
                        timeStyle="short"
                      />
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
