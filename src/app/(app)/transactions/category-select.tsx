"use client";

import { useTransition } from "react";
import { updateTransactionCategory } from "@/app/actions/transactions";
import type { CategoryKind } from "@/generated/prisma/enums";
import { CATEGORY_KIND_LABEL } from "@/lib/labels";
import { cn } from "@/lib/cn";

type CategoryOption = {
  id: string;
  name: string;
  kind: CategoryKind;
};

const KIND_ORDER: CategoryKind[] = ["EXPENSE", "INCOME", "TRANSFER"];

export function CategorySelect({
  transactionId,
  value,
  categories,
  disabled = false,
}: {
  transactionId: string;
  value: string | null;
  categories: CategoryOption[];
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  const onChange = (categoryId: string) => {
    const formData = new FormData();
    formData.set("id", transactionId);
    formData.set("categoryId", categoryId);
    startTransition(() => {
      void updateTransactionCategory(formData);
    });
  };

  return (
    <select
      defaultValue={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled || pending}
      className={cn(
        "field max-w-[168px] py-1 text-[11px]",
        pending && "opacity-60",
      )}
      aria-label="Categoria da transação"
    >
      <option value="">Sem categoria</option>
      {KIND_ORDER.map((kind) => {
        const options = categories.filter((category) => category.kind === kind);
        if (options.length === 0) return null;
        return (
          <optgroup key={kind} label={CATEGORY_KIND_LABEL[kind]}>
            {options.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}
