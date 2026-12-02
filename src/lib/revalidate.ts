import { revalidatePath } from "next/cache";

const FINANCE_PATHS = [
  "/dashboard",
  "/transactions",
  "/budgets",
  "/goals",
  "/accounts",
  "/connections",
  "/import",
  "/categories",
  "/settings",
];

export function revalidateFinance() {
  for (const path of FINANCE_PATHS) {
    revalidatePath(path);
  }
}
