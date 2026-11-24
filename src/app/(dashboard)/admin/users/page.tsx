import { UserPlusIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { PaginationLinks } from "@/components/pagination-links";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listUsers } from "@/features/admin/queries";
import { requireRole } from "@/lib/rbac/guards";
import { ROLE_LABEL, ROLES } from "@/lib/rbac/permissions";
import { pageParam } from "@/lib/search-params";
import { userFiltersSchema } from "@/lib/validation/admin";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const filters = userFiltersSchema.parse(params);
  const page = pageParam(params);
  const { users, total, pages } = await listUsers(filters, page);

  const query = (p: number) => {
    const qs = new URLSearchParams();
    if (filters.q) qs.set("q", filters.q);
    if (filters.role) qs.set("role", filters.role);
    if (filters.status) qs.set("status", filters.status);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/admin/users?${s}` : "/admin/users";
  };

  return (
    <>
      <PageHeader
        title="Users"
        description="Create teacher and admin accounts, change roles and suspend access."
        actions={
          <Button asChild>
            <Link href="/admin/users/new">
              <UserPlusIcon aria-hidden /> New user
            </Link>
          </Button>
        }
      />

      <form
        method="get"
        action="/admin/users"
        className="mb-4 flex flex-wrap items-end gap-2"
        role="search"
        aria-label="Filter users"
      >
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor="q" className="text-sm font-medium">
            Name or email
          </label>
          <Input id="q" name="q" defaultValue={filters.q ?? ""} placeholder="Search…" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="role" className="text-sm font-medium">
            Role
          </label>
          <NativeSelect id="role" name="role" defaultValue={filters.role ?? ""}>
            <NativeSelectOption value="">All roles</NativeSelectOption>
            {ROLES.map((r) => (
              <NativeSelectOption key={r} value={r}>
                {ROLE_LABEL[r]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="status" className="text-sm font-medium">
            Status
          </label>
          <NativeSelect id="status" name="status" defaultValue={filters.status ?? ""}>
            <NativeSelectOption value="">Any status</NativeSelectOption>
            <NativeSelectOption value="ACTIVE">Active</NativeSelectOption>
            <NativeSelectOption value="SUSPENDED">Suspended</NativeSelectOption>
            <NativeSelectOption value="UNVERIFIED">Email not confirmed</NativeSelectOption>
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      {users.length === 0 ? (
        <EmptyState icon={UsersIcon} title="No users match" description="Try other filters." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="hidden lg:table-cell">Last sign-in</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="whitespace-normal">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="block font-medium underline-offset-4 hover:underline"
                    >
                      {u.name}
                    </Link>
                    <span className="block text-xs break-all text-muted-foreground">{u.email}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{ROLE_LABEL[u.role.name]}</Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {u.status === "SUSPENDED" ? (
                      <Badge variant="destructive">Suspended</Badge>
                    ) : !u.emailVerifiedAt ? (
                      <Badge variant="outline">Email not confirmed</Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">Active</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {u.lastLoginAt ? (
                      <LocalTime
                        iso={u.lastLoginAt.toISOString()}
                        dateStyle="medium"
                        timeStyle="short"
                      />
                    ) : (
                      "Never"
                    )}
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground sm:table-cell">
                    <LocalTime iso={u.createdAt.toISOString()} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationLinks
            page={page}
            pageCount={pages}
            total={total}
            noun="users"
            hrefFor={query}
          />
        </>
      )}
    </>
  );
}
