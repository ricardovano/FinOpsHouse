"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SubmitButton({
  children,
  pendingLabel,
  className = "btn btn-ghost",
  title,
}: {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={cn(className)}
      disabled={pending}
      title={title}
    >
      {pending ? (pendingLabel ?? "Salvando...") : children}
    </button>
  );
}
