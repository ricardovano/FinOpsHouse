"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTransition } from "react";
import { Loader2, Link2, RefreshCw, Search } from "lucide-react";
import { Badge, Card, SectionHeader } from "@/components/ui";

type LinkResult = {
  itemId: string;
  institution: string;
  accounts: { accountId: string; connectionId: string; name: string }[];
  sync: {
    accountName: string;
    created: number;
    updated: number;
    skipped: number;
    status: "ok" | "error";
    error?: string;
  }[];
};

type SyncResult = {
  totals: {
    connections: number;
    fetched: number;
    created: number;
    updated: number;
    skipped: number;
    errors: number;
  };
};

type AvailableItem = {
  id: string;
  institution: string;
  status: string;
  executionStatus: string;
  error: string | null;
  lastUpdatedAt: string | null;
};

export function ConnectionsPanel({ hasConnections }: { hasConnections: boolean }) {
  const router = useRouter();
  const [itemId, setItemId] = useState("");
  const [pendingLink, startLink] = useTransition();
  const [pendingSync, startSync] = useTransition();
  const [pendingItems, startItems] = useTransition();
  const [items, setItems] = useState<AvailableItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function connectItem(rawItemId: string) {
    const nextItemId = rawItemId.trim();
    if (!nextItemId) {
      setError("Cole o itemId da conexão do Meu Pluggy.");
      return;
    }
    setError(null);
    setMessage(null);
    startLink(async () => {
      try {
        const response = await fetch("/api/pluggy/link", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ itemId: nextItemId }),
        });
        const payload = (await response.json()) as LinkResult & { error?: string };
        if (!response.ok) {
          setError(payload.error ?? "Não foi possível conectar o item.");
          return;
        }

        const totals = payload.sync.reduce(
          (acc, result) => ({
            created: acc.created + result.created,
            updated: acc.updated + result.updated,
            errors: acc.errors + (result.status === "error" ? 1 : 0),
          }),
          { created: 0, updated: 0, errors: 0 },
        );
        setItemId("");
        setItems((current) => current.filter((item) => item.id !== nextItemId));
        setMessage(
          `${payload.institution}: ${payload.accounts.length} conta(s) conectada(s), ${totals.created} transação(ões) importada(s)${
            totals.updated ? ` e ${totals.updated} atualizada(s)` : ""
          }.`,
        );
        router.refresh();
      } catch {
        setError("Falha de rede ao conectar. Tente novamente.");
      }
    });
  }

  function link(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    connectItem(itemId);
  }

  function findItems() {
    setError(null);
    setMessage(null);
    startItems(async () => {
      try {
        const response = await fetch("/api/pluggy/items", { cache: "no-store" });
        const payload = (await response.json()) as {
          items?: AvailableItem[];
          error?: string;
        };
        if (!response.ok) {
          setError(payload.error ?? "Não foi possível buscar as conexões.");
          return;
        }
        setItems(payload.items ?? []);
        setMessage(
          payload.items?.length
            ? `${payload.items.length} conexão(ões) disponível(is) encontrada(s).`
            : "Nenhuma conexão disponível. Verifique se o conector MeuPluggy está vinculado à aplicação no Dashboard.",
        );
      } catch {
        setError("Falha de rede ao buscar as conexões.");
      }
    });
  }

  function syncAll() {
    setError(null);
    setMessage(null);
    startSync(async () => {
      try {
        const response = await fetch("/api/pluggy/sync", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        });
        const payload = (await response.json()) as SyncResult & { error?: string };
        if (!response.ok) {
          setError(payload.error ?? "Não foi possível sincronizar.");
          return;
        }
        const { totals } = payload;
        setMessage(
          `Sincronização concluída: ${totals.created} nova(s), ${totals.updated} atualizada(s), ${totals.skipped} sem alteração${
            totals.errors ? `, ${totals.errors} erro(s)` : ""
          }.`,
        );
        router.refresh();
      } catch {
        setError("Falha de rede ao sincronizar. Tente novamente.");
      }
    });
  }

  return (
    <Card className="mb-6 overflow-hidden">
      <SectionHeader
        title="Conectar banco"
        subtitle="Busque as conexões autorizadas ou cole um itemId manualmente"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-ghost text-xs"
              onClick={findItems}
              disabled={pendingItems}
            >
              {pendingItems ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Buscar conexões
            </button>
            {hasConnections ? (
              <button
                type="button"
                className="btn btn-ghost text-xs"
                onClick={syncAll}
                disabled={pendingSync}
              >
                {pendingSync ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Sincronizar tudo
              </button>
            ) : null}
          </div>
        }
      />

      {items.length > 0 ? (
        <div className="border-b border-line-soft px-5 py-3">
          <p className="mb-2 text-xs font-medium text-fg">Conexões encontradas</p>
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-xl border border-line-soft bg-white/[.02] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">{item.institution}</p>
                  <p className="truncate font-mono text-[10px] text-muted">{item.id}</p>
                  <p className="text-[11px] text-muted">
                    {item.status} · {item.executionStatus}
                    {item.error ? ` · ${item.error}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary shrink-0 text-xs"
                  onClick={() => connectItem(item.id)}
                  disabled={pendingLink}
                >
                  {pendingLink ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Conectar esta
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <form onSubmit={link} className="space-y-3 px-5 py-4">
        <div>
          <label className="label" htmlFor="pluggy-item-id">
            itemId da conexão
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="pluggy-item-id"
              name="itemId"
              className="field font-mono"
              placeholder="00000000-0000-0000-0000-000000000000"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              disabled={pendingLink}
            />
            <button
              type="submit"
              className="btn btn-primary shrink-0"
              disabled={pendingLink}
            >
              {pendingLink ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Conectar
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            O vínculo e o consentimento são feitos no Meu Pluggy. Aqui só
            guardamos a referência do item e criamos as contas locais.
          </p>
        </div>

        {error ? <Badge tone="expense">{error}</Badge> : null}
        {message ? <Badge tone="income">{message}</Badge> : null}
      </form>
    </Card>
  );
}
