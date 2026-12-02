"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function LiveSync() {
  const router = useRouter();
  const [status, setStatus] = useState<"connecting" | "online" | "offline">(
    "connecting",
  );
  const [, startTransition] = useTransition();

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const source = new EventSource("/api/events");

    source.onopen = () => setStatus("online");

    source.onmessage = (event) => {
      if (!event.data || event.data === "ping") return;
      setStatus("online");
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        startTransition(() => router.refresh());
      }, 250);
    };

    source.onerror = () => setStatus("offline");

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      source.close();
    };
  }, [router]);

  const label =
    status === "online"
      ? "Ao vivo"
      : status === "connecting"
        ? "Conectando"
        : "Reconectando";

  return (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted"
      title="Os dados são atualizados automaticamente quando algo muda."
    >
      <span
        className={
          status === "online"
            ? "live-dot h-1.5 w-1.5 rounded-full bg-income"
            : status === "connecting"
              ? "live-dot h-1.5 w-1.5 rounded-full bg-warn"
              : "h-1.5 w-1.5 rounded-full bg-expense"
        }
      />
      {label}
    </span>
  );
}
