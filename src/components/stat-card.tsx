import type { LucideIcon } from "lucide-react";
import { EmojiTile, emojiForIcon } from "@/components/emoji";
import { Card, CardContent } from "@/components/ui/card";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
}) {
  const emoji = Icon ? emojiForIcon(Icon) : undefined;
  return (
    <Card data-slot="stat-card">
      <CardContent className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p data-slot="stat-value" className="mt-2 text-3xl font-medium tabular-nums">
            {value}
          </p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {emoji ? (
          <EmojiTile name={emoji} />
        ) : Icon ? (
          <span className="flex size-10 items-center justify-center rounded-[10px] bg-muted text-foreground">
            <Icon className="size-5" aria-hidden />
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}
