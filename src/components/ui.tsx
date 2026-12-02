import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/money";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={cn("card", className)}>{children}</section>;
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        ) : null}
      </div>
      {children ? (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      ) : null}
    </header>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export type Tone = "brand" | "income" | "expense" | "warn" | "muted";

const TONE_BG: Record<Tone, string> = {
  brand: "bg-brand/15 text-brand",
  income: "bg-income/15 text-income",
  expense: "bg-expense/15 text-expense",
  warn: "bg-warn/15 text-warn",
  muted: "bg-white/5 text-muted",
};

const TONE_BAR: Record<Tone, string> = {
  brand: "bg-brand",
  income: "bg-income",
  expense: "bg-expense",
  warn: "bg-warn",
  muted: "bg-muted",
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
  delta,
  positiveIsGood = true,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  delta?: number | null;
  positiveIsGood?: boolean;
}) {
  const deltaGood =
    delta === null || delta === undefined || delta === 0
      ? null
      : delta > 0 === positiveIsGood;

  return (
    <div className="card fade-up relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl",
              TONE_BG[tone],
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-fg">
        {value}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        {delta !== undefined && delta !== null ? (
          <span
            className={cn(
              "chip",
              deltaGood === null
                ? ""
                : deltaGood
                  ? "border-income/30 bg-income/10 text-income"
                  : "border-expense/30 bg-expense/10 text-expense",
            )}
          >
            {delta > 0 ? "↑" : delta < 0 ? "↓" : "→"}{" "}
            {formatPercent(Math.abs(delta), 0)}
          </span>
        ) : null}
        {hint ? <span>{hint}</span> : null}
      </div>
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-70",
          TONE_BAR[tone],
        )}
      />
    </div>
  );
}

export function Progress({
  value,
  tone = "brand",
  className,
}: {
  value: number;
  tone?: Tone;
  className?: string;
}) {
  const width = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/8", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
    >
      <div
        className={cn("h-full rounded-full transition-all", TONE_BAR[tone])}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function Badge({
  children,
  tone = "muted",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span className={cn("chip", TONE_BG[tone], "border-transparent", className)}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon ? (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/5 text-muted">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium text-fg">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function LinkButton({
  href,
  children,
  variant = "ghost",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "ghost";
}) {
  return (
    <Link
      href={href}
      className={cn("btn", variant === "primary" ? "btn-primary" : "btn-ghost")}
    >
      {children}
    </Link>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-warn/25 bg-warn/10 px-3 py-2 text-xs text-warn">
      {children}
    </p>
  );
}
