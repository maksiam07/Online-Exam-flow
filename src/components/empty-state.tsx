import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmojiTile, emojiForIcon } from "@/components/emoji";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  const emoji = emojiForIcon(Icon);
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-(--area-tint) px-6 py-14 text-center">
      {emoji ? (
        <EmojiTile name={emoji} size={32} className="mb-4 size-14 rounded-2xl" />
      ) : (
        <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Icon className="size-6" aria-hidden />
        </span>
      )}
      <p className="font-medium">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
