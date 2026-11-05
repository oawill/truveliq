import Link from "next/link";
import { AlertCircle, Loader2, Inbox } from "lucide-react";
import { Button, cn } from "@truvexa/ui";
import { errMsg, isAuthError } from "@/lib/api";

export function Loading({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center gap-3 py-10 text-navy-700", className)}>
      <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-start", className)}>
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-semibold">We couldn’t complete that.</p>
        <p className="mt-0.5">{errMsg(error)}</p>
      </div>
      <div className="flex gap-2">
        {isAuthError(error) && <Button asChild size="sm" variant="outline"><Link href="/login">Log in</Link></Button>}
        {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>}
      </div>
    </div>
  );
}

export function Notice({ children, tone = "info", className }: { children: React.ReactNode; tone?: "info" | "warn" | "ok"; className?: string }) {
  const t = { info: "border-sky-200 bg-sky-50 text-sky-950", warn: "border-amber-200 bg-amber-50 text-amber-950", ok: "border-emerald-200 bg-emerald-50 text-emerald-950" }[tone];
  return <div className={cn("rounded-xl border p-4 text-sm leading-relaxed", t, className)}>{children}</div>;
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-navy-400" aria-hidden />
      <h3 className="mt-3 text-base font-semibold text-navy-900">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-navy-700">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageShell({ title, intro, children, width = "max-w-5xl" }: { title: string; intro?: React.ReactNode; children: React.ReactNode; width?: string }) {
  return (
    <div className={cn("print-area mx-auto w-full px-4 py-10 sm:px-6 lg:px-8", width)}>
      <h1 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">{title}</h1>
      {intro && <div className="mt-3 max-w-3xl text-base leading-relaxed text-navy-700">{intro}</div>}
      <div className="mt-8">{children}</div>
    </div>
  );
}
