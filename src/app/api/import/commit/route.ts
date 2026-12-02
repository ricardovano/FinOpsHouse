import { NextResponse } from "next/server";
import { canWrite, getSession } from "@/lib/auth";
import { commitImport } from "@/lib/ingestion/service";
import { IngestionError } from "@/lib/ingestion/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!canWrite(session.user.role)) {
    return NextResponse.json(
      { error: "Seu perfil é somente leitura." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  try {
    const result = await commitImport({
      householdId: session.user.householdId,
      userId: session.user.id,
      input: body,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof IngestionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("import commit failed", error);
    return NextResponse.json(
      { error: "Falha ao salvar a importação." },
      { status: 500 },
    );
  }
}
