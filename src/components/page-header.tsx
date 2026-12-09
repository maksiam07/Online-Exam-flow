import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    // Wraps (instead of overflowing) when the actions do not fit beside the title.
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 md:mb-10">
      <div className="min-w-0 flex-[1_1_20rem]">
        <h1 className="text-3xl font-semibold tracking-[-0.02em] text-balance">{title}</h1>
        {description ? (
          <p className="mt-2 text-[15px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
