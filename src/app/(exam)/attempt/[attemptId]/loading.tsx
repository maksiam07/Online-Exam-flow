import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div
      className="mx-auto flex max-w-3xl flex-col gap-4 p-6"
      aria-busy="true"
      aria-label="Loading exam"
    >
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
