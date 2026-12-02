"use client";

import { useActionState } from "react";
import { setBudget } from "@/app/actions/budgets";
import type { FormState } from "@/lib/action-state";
import { centsToInput } from "@/lib/money";

export function BudgetLimitForm({
  categoryId,
  month,
  limitCents,
}: {
  categoryId: string;
  month: string;
  limitCents: number | null;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    setBudget,
    null,
  );

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="categoryId" value={categoryId} />
      <input type="hidden" name="month" value={month} />
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-muted">
          R$
        </span>
        <input
          name="amount"
          defaultValue={limitCents ? centsToInput(limitCents) : ""}
          placeholder="0,00"
          inputMode="decimal"
          aria-label="Limite mensal"
          className="field w-28 py-1.5 pl-8 text-xs"
        />
      </div>
      <button
        type="submit"
        className="btn btn-ghost px-2.5 py-1.5 text-[11px]"
        disabled={pending}
      >
        {pending ? "..." : "Salvar"}
      </button>
      {state && !state.ok ? (
        <span className="max-w-28 text-[10px] leading-tight text-expense">
          {state.message}
        </span>
      ) : null}
      {state?.ok ? (
        <span className="text-[10px] text-income">Salvo</span>
      ) : null}
    </form>
  );
}
