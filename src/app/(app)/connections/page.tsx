import {
  AlertTriangle,
  CreditCard,
  Landmark,
  Link2,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import Link from "next/link";
import { disconnectPluggyConnection } from "@/app/actions/connections";
import { Badge, Card, EmptyState, Hint, PageHeader, SectionHeader } from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isPluggyConfigured } from "@/lib/pluggy/client";
import { formatBRL } from "@/lib/money";
import { ConnectionsPanel } from "./connections-panel";
import { SyncConnectionButton } from "./sync-connection-button";

export const metadata = { title: "Conexões" };

export default async function ConnectionsPage() {
  const session = await requireUser();
  const configured = isPluggyConfigured();
  const writable = canWrite(session.user.role);

  const connections = await prisma.bankConnection.findMany({
    where: { householdId: session.user.householdId },
    orderBy: { createdAt: "asc" },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          type: true,
          currency: true,
          openingBalanceCents: true,
          externalBalanceCents: true,
          externalBalanceAt: true,
          archived: true,
        },
      },
    },
  });

  const rows = connections.map((connection) => ({
    id: connection.id,
    accountId: connection.accountId,
    accountName: connection.account.name,
    accountType: connection.account.type,
    currency: connection.account.currency,
    balanceCents:
      connection.account.externalBalanceCents ??
      connection.account.openingBalanceCents,
    archived: connection.account.archived,
    institutionName: connection.institutionName,
    providerItemId: connection.providerItemId,
    status: connection.status,
    lastSyncAt: connection.lastSyncAt?.toISOString() ?? null,
    lastSyncError: connection.lastSyncError,
  }));

  return (
    <div>
      <PageHeader
        title="Conexões"
        subtitle="Contas sincronizadas automaticamente via Meu Pluggy (Open Finance)"
      />

      {!configured ? (
        <div className="mb-6 space-y-3">
          <Hint>
            As credenciais da Pluggy ainda não estão configuradas. Defina{" "}
            <code className="font-mono">PLUGGY_CLIENT_ID</code> e{" "}
            <code className="font-mono">PLUGGY_CLIENT_SECRET</code> no{" "}
            <code className="font-mono">.env</code> e reinicie o servidor.
          </Hint>
          <Card className="p-5">
            <SectionHeader
              title="Como conectar suas contas"
              subtitle="O consentimento acontece no Meu Pluggy; aqui só vinculamos o item"
            />
            <ol className="mt-4 space-y-3 text-sm text-muted">
              {[
                "Crie sua conta gratuita em meu.pluggy.ai e conecte Itaú, Nubank e demais bancos.",
                "No dashboard.pluggy.ai, crie uma aplicação e copie Client ID e Client Secret.",
                "Ative o conector “MeuPluggy” nessa aplicação e autorize cada banco conectado.",
                "Copie o itemId de cada conexão e cole no formulário abaixo.",
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      ) : null}

      {configured && writable ? (
        <ConnectionsPanel hasConnections={rows.length > 0} />
      ) : null}

      {configured && !writable ? (
        <Hint>
          Seu perfil é somente leitura; você pode acompanhar, mas não conectar.
        </Hint>
      ) : null}

      <Card className="mt-6 overflow-hidden">
        <SectionHeader
          title={`Conexões da casa (${rows.length})`}
          subtitle="Última sincronização, saldo do banco e status"
        />
        {rows.length === 0 ? (
          <EmptyState
            icon={<Link2 className="h-5 w-5" />}
            title="Nenhuma conta conectada"
            description="Conecte um banco pelo Meu Pluggy e informe o itemId para importar saldos e transações automaticamente."
          />
        ) : (
          <ul className="divide-y divide-line-soft">
            {rows.map((connection) => (
              <li
                key={connection.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-muted">
                    {connection.accountType === "CREDIT_CARD" ? (
                      <CreditCard className="h-5 w-5" />
                    ) : (
                      <Landmark className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href="/accounts"
                        className="truncate text-sm font-medium text-fg hover:text-brand"
                      >
                        {connection.accountName}
                      </Link>
                      {connection.archived ? (
                        <Badge tone="muted">Arquivada</Badge>
                      ) : null}
                      {connection.status === "ERROR" ? (
                        <Badge tone="expense">Erro</Badge>
                      ) : (
                        <Badge tone="income">Ativa</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {connection.institutionName ?? "Pluggy"}
                      {" · "}
                      {formatBRL(connection.balanceCents)}
                      {connection.lastSyncAt
                        ? ` · sincronizada em ${formatDateTime(connection.lastSyncAt)}`
                        : " · nunca sincronizada"}
                    </p>
                    {connection.lastSyncError ? (
                      <p className="mt-1 flex items-start gap-1 text-xs text-expense">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{connection.lastSyncError}</span>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {writable ? (
                    <>
                      <SyncConnectionButton
                        connectionId={connection.id}
                        accountName={connection.accountName}
                      />
                      <form action={disconnectPluggyConnection}>
                        <input type="hidden" name="id" value={connection.id} />
                        <button
                          type="submit"
                          className="btn btn-ghost text-xs text-muted hover:text-expense"
                          title="Remove o vínculo e mantém o histórico"
                        >
                          <Unplug className="h-3.5 w-3.5" /> Desconectar
                        </button>
                      </form>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
        <ShieldCheck className="h-3.5 w-3.5" />
        Seus dados bancários ficam no Meu Pluggy; o portal só recebe saldos e
        transações pela API oficial da Pluggy.
      </p>
    </div>
  );
}

function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
