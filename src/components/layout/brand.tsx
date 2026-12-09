import Image from "next/image";
import Link from "next/link";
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
      {/* Decorative: the link is named by the text next to it. */}
      <Image
        src="/logo.png"
        alt=""
        width={45}
        height={40}
        loading="eager"
        className="shrink-0 rounded-md bg-(--logo-backdrop) dark:p-0.5"
      />
      <span className="font-display text-[1.375rem] leading-none font-extrabold tracking-[-0.03em]">
        {APP_NAME}
      </span>
    </Link>
  );
}
