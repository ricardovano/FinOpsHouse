import { NextResponse } from "next/server";
import { IngestionError } from "@/lib/ingestion/types";
import { PluggyError } from "./client";

/** Translates Pluggy/ingestion errors into UI-friendly JSON responses. */
export function pluggyErrorResponse(error: unknown) {
  if (error instanceof IngestionError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (error instanceof PluggyError) {
    const status =
      error.status === 429
        ? 429
        : error.status === 503
          ? 503
          : error.status >= 500
            ? 502
            : 400;
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status },
    );
  }

  console.error("pluggy request failed", error);
  return NextResponse.json(
    { error: "Falha ao falar com a Pluggy. Tente novamente." },
    { status: 500 },
  );
}
