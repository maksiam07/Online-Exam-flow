import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { CreateUserForm } from "@/features/admin/components/create-user-form";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "New user" };

export default async function NewUserPage() {
  await requireRole("ADMIN");
  return (
    <>
      <PageHeader
        title="New user"
        description={
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden /> Users
          </Link>
        }
      />
      <Card className="max-w-xl">
        <CardContent>
          <CreateUserForm />
        </CardContent>
      </Card>
    </>
  );
}
