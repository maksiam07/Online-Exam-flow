import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsForm } from "@/features/admin/components/settings-form";
import { getAllSettings } from "@/features/settings/settings";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireRole("ADMIN");
  const settings = await getAllSettings();
  const zones = Intl.supportedValuesOf("timeZone");
  const timeZones = zones.includes(settings["app.timezone"])
    ? zones
    : [settings["app.timezone"], ...zones];
  if (!timeZones.includes("UTC")) timeZones.unshift("UTC");

  return (
    <>
      <PageHeader title="Settings" description="Platform-wide options. Changes are audited." />
      <Card className="max-w-2xl">
        <CardContent>
          <SettingsForm
            timeZones={timeZones}
            initial={{
              selfRegistration: settings["auth.selfRegistration"],
              timezone: settings["app.timezone"],
              emailEnabled: settings["email.enabled"],
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
