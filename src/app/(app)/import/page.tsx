import {
  FileSpreadsheet,
  Plug,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { ImportWizard } from "./import-wizard";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "Importar extrato" };

export default async function ImportPage() {
  const session = await requireUser();

  const [accounts, categories] = await Promise.all([
    prisma.account.findMany({
      where: { householdId: session.user.householdId, archived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, institution: true },
    }),
    prisma.category.findMany({
      where: { householdId: session.user.householdId, archived: false },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
      select: { id: true, name: true, kind: true },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Importar extrato"
        subtitle="Traga o OFX ou CSV do banco, revise e importe com deduplicação automática"
      />

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <ImportWizard
          accounts={accounts}
          categories={categories}
          writable={canWrite(session.user.role)}
        />

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <SectionHeader title="Como funciona" />
            <ol className="space-y-3 p-4 text-[11px] leading-relaxed text-muted">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand">
                  1
                </span>
                <span>
                  Escolha a conta de destino e envie o arquivo exportado pelo
                  banco.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand">
                  2
                </span>
                <span>
                  O adaptador detecta o formato e normaliza datas, valores e
                  identificadores.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand">
                  3
                </span>
                <span>
                  Transações já importadas são marcadas como duplicadas pelo
                  identificador único.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand">
                  4
                </span>
                <span>
                  As regras de categorização sugerem categorias — revise antes
                  de confirmar.
                </span>
              </li>
            </ol>
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader title="Formatos aceitos" />
            <ul className="divide-y divide-line-soft text-[11px]">
              <li className="flex items-center gap-2.5 px-4 py-3">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand" />
                <div>
                  <p className="font-medium text-fg">OFX / QFX</p>
                  <p className="text-[10px] text-muted">
                    Padrão Open Financial Exchange da maioria dos bancos.
                  </p>
                </div>
              </li>
              <li className="flex items-center gap-2.5 px-4 py-3">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand" />
                <div>
                  <p className="font-medium text-fg">CSV</p>
                  <p className="text-[10px] text-muted">
                    Detecta colunas de data, descrição e valor automaticamente.
                  </p>
                </div>
              </li>
              <li className="flex items-center gap-2.5 px-4 py-3">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand" />
                <div>
                  <p className="font-medium text-fg">JSON</p>
                  <p className="text-[10px] text-muted">
                    Lista de transações normalizadas, útil para integrações.
                  </p>
                </div>
              </li>
            </ul>
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader title="Próximas integrações" />
            <ul className="space-y-3 p-4 text-[11px] text-muted">
              <li className="flex gap-2.5">
                <Plug className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                API de ingestão e webhooks para automações da casa.
              </li>
              <li className="flex gap-2.5">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                MCP para conectar assistentes e agentes financeiros.
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-income" />
                Open Finance com consentimento e sincronização contínua.
              </li>
            </ul>
            <div className="flex items-start gap-2 border-t border-line-soft px-4 py-3 text-[10px] leading-relaxed text-muted">
              <Wand2 className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
              A arquitetura de adapters já separa leitura, normalização e
              commit — novos conectores reutilizam o mesmo fluxo.
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
