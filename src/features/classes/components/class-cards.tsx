import { ArrowRightIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TeacherClass } from "../queries";

/** One card per class the teacher teaches, with "details" and "new exam" shortcuts. */
export function ClassCards({ classes }: { classes: TeacherClass[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {classes.map((c) => (
        <li key={c.id}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{c.code}</Badge>
                <h3>{c.name}</h3>
              </CardTitle>
              <CardDescription>
                {c.examCount} exam{c.examCount === 1 ? "" : "s"} by you
                {c.teacherCount > 1 ? ` · ${c.teacherCount} teachers` : ""}
              </CardDescription>
            </CardHeader>
            {c.description ? (
              <CardContent>
                <p className="line-clamp-3 text-sm text-muted-foreground">{c.description}</p>
              </CardContent>
            ) : null}
            <CardFooter className="mt-auto flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/teacher/classes/${c.id}`}>
                  Class details <ArrowRightIcon aria-hidden />
                  <span className="sr-only">: {c.name}</span>
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href={`/teacher/exams/new?class=${c.id}`}>
                  <PlusIcon aria-hidden /> New exam
                  <span className="sr-only"> for {c.name}</span>
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </li>
      ))}
    </ul>
  );
}
