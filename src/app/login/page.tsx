import { redirect } from "next/navigation";
import { ArrowLeftRight, Check, PiggyBank, Users, Wallet } from "lucide-react";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

const HIGHLIGHTS = [
  {
    icon: Wallet,
    title: "Todas as contas em um só lugar",
    description: "Contas correntes, cartões, reservas e carteira consolidados.",
  },
  {
    icon: PiggyBank,
    title: "Orçamento vivo, sem planilha",
    description: "Limites por categoria com acompanhamento em tempo real.",
  },
  {
    icon: Users,
    title: "Cada membro com seu acesso",
    description: "Permissões de administrador, membro e somente leitura.",
  },
  {
    icon: ArrowLeftRight,
    title: "Importação de extratos",
    description: "OFX e CSV do seu banco, com categorização automática.",
  },
];

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line p-10 lg:flex xl:p-14">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-brand/20 blur-[120px]" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-brand-2/10 blur-[110px]" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#22b8cf] text-white shadow-lg shadow-brand/30">
            <Wallet className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div>
            <p className="text-sm font-semibold">FinOps House</p>
            <p className="text-[11px] text-muted">Portal financeiro da família</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-white/5 px-3 py-1 text-[11px] font-medium text-muted">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-income" />
            Dados atualizados em tempo real
          </p>
          <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight xl:text-5xl">
            A casa toda na mesma{" "}
            <span className="bg-gradient-to-r from-[#a99bff] via-brand to-[#38d3e8] bg-clip-text text-transparent">
              página financeira
            </span>
            .
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
            Orçamento, gastos, reservas e faturas em um painel único — com
            importação de extratos bancários e atualizações ao vivo.
          </p>

          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="rounded-2xl border border-line bg-surface/50 p-4 backdrop-blur"
                >
                  <Icon className="h-4 w-4 text-brand" />
                  <p className="mt-2.5 text-[13px] font-medium text-fg">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {item.description}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-[11px] text-muted">
          <Check className="h-3.5 w-3.5 text-income" />
          Autenticação por sessão, dados isolados por família
        </p>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#22b8cf] text-white">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">FinOps House</p>
              <p className="text-[11px] text-muted">Portal financeiro da família</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight">Bem-vindo de volta</h2>
          <p className="mt-1 text-sm text-muted">
            Entre com o acesso do seu membro da família.
          </p>

          <div className="mt-7">
            <LoginForm />
          </div>

          <p className="mt-6 text-center text-[10px] text-muted">
            FinOps House · Portal financeiro da família
          </p>
        </div>
      </section>
    </main>
  );
}
