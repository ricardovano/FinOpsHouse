"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { FormState } from "@/lib/action-state";
import { cn } from "@/lib/cn";

type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

function DialogFormBody({
  action,
  children,
  submitLabel,
  onDone,
}: {
  action: FormAction;
  children: ReactNode;
  submitLabel: string;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  useEffect(() => {
    if (!state?.ok) return;
    const timer = setTimeout(onDone, 900);
    return () => clearTimeout(timer);
  }, [state, onDone]);

  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state?.message ? (
        <p
          className={cn(
            "rounded-xl px-3 py-2 text-xs",
            state.ok
              ? "border border-income/25 bg-income/10 text-income"
              : "border border-expense/25 bg-expense/10 text-expense",
          )}
        >
          {state.message}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Salvando..." : submitLabel}
      </button>
    </form>
  );
}

export function FormDialog({
  trigger,
  title,
  description,
  action,
  submitLabel,
  children,
  triggerClassName = "btn btn-primary",
  triggerTitle,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  children: ReactNode;
  triggerClassName?: string;
  triggerTitle?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClassName}
        title={triggerTitle}
      >
        {trigger}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div
            className="absolute inset-0"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="card fade-up relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto p-5">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-fg">{title}</h2>
                {description ? (
                  <p className="mt-1 text-xs text-muted">{description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-muted transition hover:bg-white/5 hover:text-fg"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DialogFormBody
              action={action}
              submitLabel={submitLabel}
              onDone={() => setOpen(false)}
            >
              {children}
            </DialogFormBody>
          </div>
        </div>
      ) : null}
    </>
  );
}
