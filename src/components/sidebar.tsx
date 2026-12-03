"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  Plug,
  Settings2,
  Tags,
  Upload,
  Wallet,
  Landmark,
} from "lucide-react";
import { LiveSync } from "@/components/live-sync";
import { cn } from "@/lib/cn";
import { ROLE_LABEL, initials } from "@/lib/labels";
import { logout } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/dashboard", label: "Visão geral", icon: LayoutDashboard },
  { href: "/transactions", label: "Transações", icon: ArrowLeftRight },
  { href: "/budgets", label: "Orçamentos", icon: PiggyBank },
  { href: "/goals", label: "Reservas", icon: Landmark },
  { href: "/accounts", label: "Contas", icon: Wallet },
  { href: "/connections", label: "Conexões", icon: Plug },
  { href: "/import", label: "Importar", icon: Upload },
  { href: "/categories", label: "Categorias", icon: Tags },
  { href: "/settings", label: "Ajustes", icon: Settings2 },
];

export function Sidebar({
  user,
  householdName,
}: {
  user: { name: string; email: string; role: string; color: string };
  householdName: string;
}) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur-xl lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-4 py-4 lg:px-5">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#22b8cf] text-white shadow-lg shadow-brand/25">
            <Wallet className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold tracking-tight text-fg">
              FinOps House
            </span>
            <span className="block truncate text-[11px] text-muted">
              {householdName}
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2 lg:hidden">
          <LiveSync />
          <ThemeToggle />
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold text-white"
            style={{ backgroundColor: user.color }}
            title={user.name}
          >
            {initials(user.name)}
          </span>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-2 pb-3 lg:flex-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-3 lg:pb-4">
        {NAV.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition lg:text-[13px]",
                active
                  ? "bg-white/8 text-fg shadow-sm"
                  : "text-muted hover:bg-white/5 hover:text-fg",
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "text-brand" : "text-muted",
                )}
              />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-line-soft p-3 lg:block">
        <div className="mb-3 flex items-center justify-between px-1">
          <LiveSync />
          <ThemeToggle />
          <span className="text-[10px] uppercase tracking-wider text-muted/70">
            v0.1
          </span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-line-soft bg-surface-2/60 p-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
            style={{ backgroundColor: user.color }}
          >
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-fg">{user.name}</p>
            <p className="truncate text-[10px] text-muted">
              {ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] ?? user.role}
            </p>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg p-1.5 text-muted transition hover:bg-expense/10 hover:text-expense"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
