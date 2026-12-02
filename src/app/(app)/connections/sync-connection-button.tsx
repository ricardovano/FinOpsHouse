"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";

export function SyncConnectionButton({
  connectionId,
  accountName,
}: {
  connectionId: string;
  accountName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function sync() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/pluggy/sync", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ connectionId }),
        });
        const payload = (await response.json()) as { error?: string };
        if (!response.ok) {
          setError(payload.error ?? "Falha ao sincronizar.");
          return;
        }
        router.refresh();
      } catch {
        setError("Falha de rede ao sincronizar.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        className="btn btn-ghost text-xs"
        onClick={sync}
        disabled={pending}
        title={`Sincronizar ${accountName}`}
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        Sincronizar
      </button>
      {error ? (
        <span className="max-w-[12rem] truncate text-[10px] text-expense" title={error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
