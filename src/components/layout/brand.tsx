import Link from "next/link";
import { EmojiTile } from "@/components/emoji";
import { APP_NAME } from "@/lib/config";
import { cn } from "@/lib/utils";

export function Brand({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <EmojiTile name="graduation-cap" className="size-9" size={24} />
      <span className="font-display text-2xl leading-none">{APP_NAME}</span>
    </Link>
  );
}
