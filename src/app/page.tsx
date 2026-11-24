import { BarChart3Icon, ShieldCheckIcon, TimerIcon, WandSparklesIcon } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { getSetting } from "@/features/settings/settings";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

const FEATURES = [
  {
    icon: WandSparklesIcon,
    title: "Instant auto-grading",
    body: "Choice, true/false, short-answer and numeric questions are graded on the server the moment you submit, including partial credit and negative marking.",
  },
  {
    icon: TimerIcon,
    title: "Fair, resilient timing",
    body: "A server-enforced deadline, autosave on every answer and seamless resume after a refresh or a dropped connection.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Integrity by design",
    body: "Answer keys never reach the browser, every student gets their own question order, and focus changes are logged transparently.",
  },
  {
    icon: BarChart3Icon,
    title: "Actionable analytics",
    body: "Score distributions, pass rates and item analysis show teachers which questions work and which need another look.",
  },
] as const;

/** Read per request, so an administrator's change takes effect at once. */
async function selfRegistrationOpen(): Promise<boolean> {
  await connection();
  return getSetting("auth.selfRegistration");
}

async function HeaderSignUp() {
  if (!(await selfRegistrationOpen())) return null;
  return (
    <Button asChild>
      <Link href="/register">Get started</Link>
    </Button>
  );
}

function SignInButton() {
  return (
    <Button asChild size="lg">
      <Link href="/login">Sign in</Link>
    </Button>
  );
}

/** Sign-up buttons only while students may create their own accounts. */
async function HeroActions() {
  if (!(await selfRegistrationOpen())) {
    return (
      <>
        <SignInButton />
        <p className="basis-full text-sm text-muted-foreground">
          Accounts are created by your school&apos;s administrator.
        </p>
      </>
    );
  }
  return (
    <>
      <Button asChild size="lg">
        <Link href="/register">Create a student account</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link href="/login">I already have an account</Link>
      </Button>
    </>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
          <Suspense fallback={null}>
            <HeaderSignUp />
          </Suspense>
        </nav>
      </header>

      <main id="main" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-12 text-center sm:px-6 sm:pt-24">
          <p className="mb-4 text-sm font-medium text-primary">
            Online Examination &amp; Quiz System
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Run exams online. Get grades in seconds.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            {APP_TAGLINE} {APP_NAME} helps teachers build question banks and schedule exams, and
            gives students a calm, reliable place to take them.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Suspense fallback={<SignInButton />}>
              <HeroActions />
            </Suspense>
          </div>
        </section>

        <section
          aria-labelledby="features-heading"
          className="mx-auto max-w-6xl px-4 pb-24 sm:px-6"
        >
          <h2 id="features-heading" className="sr-only">
            Features
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-xl border bg-card p-5">
                <Icon className="mb-3 size-6 text-primary" aria-hidden />
                <h3 className="font-medium">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        {APP_NAME} · University thesis project
      </footer>
    </div>
  );
}
