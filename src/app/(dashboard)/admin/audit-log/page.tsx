import { ScrollTextIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { PaginationLinks } from "@/components/pagination-links";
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
import { listAuditLog } from "@/features/admin/queries";
import { requireRole } from "@/lib/rbac/guards";
import { pageParam } from "@/lib/search-params";
import { AUDIT_AREAS, auditFiltersSchema } from "@/lib/validation/admin";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditLogPage({ searchParams }: PageProps<"/admin/audit-log">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const filters = auditFiltersSchema.parse(params);
  const page = pageParam(params);
  const { entries, total, pages } = await listAuditLog(filters, page);

  const hrefFor = (p: number) => {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) qs.set(key, value);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/admin/audit-log?${s}` : "/admin/audit-log";
  };

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Security-relevant actions: sign-ins, account changes, publishing, grading, exports and settings. Entries cannot be edited."
      />

      <form
        method="get"
        action="/admin/audit-log"
        role="search"
        aria-label="Filter the audit log"
        className="mb-4 flex flex-wrap items-end gap-2"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="area" className="text-sm font-medium">
            Area
          </label>
          <NativeSelect id="area" name="area" defaultValue={filters.area ?? ""}>
            <NativeSelectOption value="">Everything</NativeSelectOption>
            {AUDIT_AREAS.map((a) => (
              <NativeSelectOption key={a} value={a}>
                {a}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex min-w-44 flex-1 flex-col gap-1">
          <label htmlFor="actor" className="text-sm font-medium">
            Who (name or email)
          </label>
          <Input id="actor" name="actor" defaultValue={filters.actor ?? ""} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="from" className="text-sm font-medium">
            From (UTC)
          </label>
          <Input id="from" name="from" type="date" defaultValue={filters.from ?? ""} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="to" className="text-sm font-medium">
            To (UTC)
          </label>
          <Input id="to" name="to" type="date" defaultValue={filters.to ?? ""} />
        </div>
        {filters.entity ? <input type="hidden" name="entity" value={filters.entity} /> : null}
        <Button type="submit" variant="outline">
          Filter
        </Button>
        {Object.values(filters).some(Boolean) ? (
          <Button asChild variant="ghost">
            <Link href="/admin/audit-log">Clear</Link>
          </Button>
        ) : null}
      </form>
      {filters.entity ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Showing entries about <code className="text-xs">{filters.entity}</code>.
        </p>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState icon={ScrollTextIcon} title="No entries" description="Try other filters." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="hidden md:table-cell">Who</TableHead>
                <TableHead className="hidden lg:table-cell">IP</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id} className="align-top">
                  <TableCell className="text-muted-foreground">
                    <LocalTime
                      iso={e.createdAt.toISOString()}
                      dateStyle="short"
                      timeStyle="medium"
                    />
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <code className="text-xs font-medium">{e.action}</code>
                    <span className="block text-xs text-muted-foreground">
                      {e.entityType}
                      {e.entityId ? (
                        <>
                          {" "}
                          <Link
                            href={`/admin/audit-log?entity=${encodeURIComponent(e.entityId)}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {e.entityId.slice(0, 10)}…
                          </Link>
                        </>
                      ) : null}
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-normal md:table-cell">
                    {e.actor ? (
                      <>
                        <Link
                          href={`/admin/users/${e.actor.id}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {e.actor.name}
                        </Link>
                        <span className="block text-xs break-all text-muted-foreground">
                          {e.actor.email}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">System</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                    {e.ip ?? "—"}
                  </TableCell>
                  <TableCell className="max-w-[22rem] whitespace-normal">
                    {e.metadata ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                          Show
                        </summary>
                        <pre className="mt-1 max-h-48 overflow-auto rounded bg-muted p-2 text-xs break-all whitespace-pre-wrap">
                          {JSON.stringify(e.metadata, null, 2)}
                        </pre>
                        {e.userAgent ? (
                          <p className="mt-1 text-xs break-all text-muted-foreground">
                            {e.userAgent}
                          </p>
                        ) : null}
                      </details>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationLinks
            page={page}
            pageCount={pages}
            total={total}
            noun="entries"
            hrefFor={hrefFor}
          />
        </>
      )}
    </>
  );
}
