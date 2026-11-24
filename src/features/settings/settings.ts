import "server-only";
import { z } from "zod";
import { db } from "@/lib/server/db";

/**
 * Typed system settings. Each key has a schema and a default, so a missing or malformed
 * row can never break the app — it silently falls back to the default.
 */
export const SETTING_DEFINITIONS = {
  "auth.selfRegistration": { schema: z.boolean(), defaultValue: true },
  "app.timezone": { schema: z.string().min(1).max(64), defaultValue: "UTC" },
  "email.enabled": { schema: z.boolean(), defaultValue: true },
} as const;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;
export type SettingValue<K extends SettingKey> = z.output<
  (typeof SETTING_DEFINITIONS)[K]["schema"]
>;

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const definition = SETTING_DEFINITIONS[key];
  const row = await db.systemSetting.findUnique({ where: { key } });
  if (!row) return definition.defaultValue as SettingValue<K>;
  const parsed = definition.schema.safeParse(row.value);
  return (parsed.success ? parsed.data : definition.defaultValue) as SettingValue<K>;
}
