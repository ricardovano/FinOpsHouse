"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { shiftMonth } from "@/lib/dates";

export function MonthPicker({ month, label }: { month: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = (nextMonth: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("mes", nextMonth);
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface/70 p-1">
      <button
        type="button"
        onClick={() => go(shiftMonth(month, -1))}
        className="rounded-lg p-1.5 text-muted transition hover:bg-white/5 hover:text-fg"
        aria-label="Mês anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <div className="relative flex items-center gap-2 px-2">
        <CalendarDays className="h-3.5 w-3.5 text-muted" />
        <span className="min-w-[124px] text-center text-xs font-semibold text-fg">
          {label}
        </span>
        <input
          type="month"
          value={month}
          onChange={(event) => {
            if (event.target.value) go(event.target.value);
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Escolher mês"
        />
      </div>
      <button
        type="button"
        onClick={() => go(shiftMonth(month, 1))}
        className="rounded-lg p-1.5 text-muted transition hover:bg-white/5 hover:text-fg"
        aria-label="Próximo mês"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
