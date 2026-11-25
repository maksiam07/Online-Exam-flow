import {
  BarChart3Icon,
  BellIcon,
  BookOpenIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  FileQuestionIcon,
  GraduationCapIcon,
  LibraryBigIcon,
  ListChecksIcon,
  MailIcon,
  MailWarningIcon,
  PlayIcon,
  PresentationIcon,
  ScrollTextIcon,
  SendIcon,
  ShieldCheckIcon,
  TimerIcon,
  TrophyIcon,
  UsersIcon,
  UsersRoundIcon,
  WandSparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Decorative 3D emoji: Microsoft Fluent Emoji (MIT, see public/emoji/LICENSE.txt), stored as
 * 96 px PNGs so they look the same on every device. Each one has a pastel tile colour.
 */
const EMOJI_TINT = {
  "bar-chart": "var(--tint-blue)",
  bell: "var(--tint-yellow)",
  books: "var(--tint-sky)",
  busts: "var(--tint-purple)",
  calendar: "var(--tint-blue)",
  "card-file-box": "var(--tint-yellow)",
  "check-mark": "var(--tint-green)",
  envelope: "var(--tint-sky)",
  gear: "var(--tint-blue)",
  "graduation-cap": "var(--tint-mint)",
  house: "var(--tint-peach)",
  "magic-wand": "var(--tint-pink)",
  memo: "var(--tint-sky)",
  question: "var(--tint-pink)",
  rocket: "var(--tint-blue)",
  school: "var(--tint-peach)",
  scroll: "var(--tint-yellow)",
  shield: "var(--tint-sky)",
  "smiling-face": "var(--tint-yellow)",
  stopwatch: "var(--tint-green)",
  student: "var(--tint-mint)",
  teacher: "var(--tint-green)",
  trophy: "var(--tint-yellow)",
  warning: "var(--tint-peach)",
  "writing-hand": "var(--tint-purple)",
} as const;

export type EmojiName = keyof typeof EMOJI_TINT;

export function Emoji({
  name,
  size = 20,
  className,
}: {
  name: EmojiName;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={`/emoji/${name}.png`}
      alt=""
      width={size}
      height={size}
      unoptimized
      draggable={false}
      className={cn("shrink-0 select-none", className)}
    />
  );
}

/** An emoji on its pastel tile (logo, stat cards, feature cards, empty states). */
export function EmojiTile({
  name,
  size = 24,
  className,
}: {
  name: EmojiName;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-[10px]", className)}
      style={{ backgroundColor: EMOJI_TINT[name] }}
    >
      <Emoji name={name} size={size} />
    </span>
  );
}

// Shared components still receive Lucide icons from their pages; this picks the emoji to show.
const EMOJI_FOR_ICON = new Map<LucideIcon, EmojiName>([
  [BarChart3Icon, "bar-chart"],
  [BellIcon, "bell"],
  [BookOpenIcon, "books"],
  [CalendarClockIcon, "calendar"],
  [ClipboardCheckIcon, "check-mark"],
  [ClipboardListIcon, "memo"],
  [FileQuestionIcon, "question"],
  [GraduationCapIcon, "student"],
  [LibraryBigIcon, "card-file-box"],
  [ListChecksIcon, "memo"],
  [MailIcon, "envelope"],
  [MailWarningIcon, "warning"],
  [PlayIcon, "writing-hand"],
  [PresentationIcon, "teacher"],
  [ScrollTextIcon, "scroll"],
  [SendIcon, "rocket"],
  [ShieldCheckIcon, "shield"],
  [TimerIcon, "stopwatch"],
  [TrophyIcon, "trophy"],
  [UsersIcon, "busts"],
  [UsersRoundIcon, "school"],
  [WandSparklesIcon, "magic-wand"],
]);

export function emojiForIcon(icon: LucideIcon): EmojiName | undefined {
  return EMOJI_FOR_ICON.get(icon);
}
