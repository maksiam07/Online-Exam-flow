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

/** All settings at once (one query), with defaults for missing or malformed rows. */
export async function getAllSettings(): Promise<{ [K in SettingKey]: SettingValue<K> }> {
  const rows = await db.systemSetting.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const result = {} as Record<SettingKey, unknown>;
  for (const key of Object.keys(SETTING_DEFINITIONS) as SettingKey[]) {
    const definition = SETTING_DEFINITIONS[key];
    const parsed = definition.schema.safeParse(byKey.get(key));
    result[key] = parsed.success ? parsed.data : definition.defaultValue;
  }
  return result as { [K in SettingKey]: SettingValue<K> };
}

export async function setSetting<K extends SettingKey>(
  key: K,
  value: SettingValue<K>,
  updatedById: string,
): Promise<void> {
  const parsed = SETTING_DEFINITIONS[key].schema.parse(value);
  await db.systemSetting.upsert({
    where: { key },
    create: { key, value: parsed, updatedById },
    update: { value: parsed, updatedById },
  });
}
