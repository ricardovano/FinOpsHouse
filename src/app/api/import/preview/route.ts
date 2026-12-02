import { NextResponse } from "next/server";
import { canWrite, getSession } from "@/lib/auth";
import { decodeStatement } from "@/lib/ingestion/decode";
import { buildImportPreview } from "@/lib/ingestion/service";
import { IngestionError } from "@/lib/ingestion/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE = 10 * 1024 * 1024;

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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Não foi possível ler o formulário." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  const accountId = String(formData.get("accountId") ?? "");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Selecione um arquivo de extrato." },
      { status: 400 },
    );
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "O arquivo está vazio." }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "O arquivo passa de 10 MB. Divida o extrato em partes." },
      { status: 413 },
    );
  }
  if (!accountId) {
    return NextResponse.json(
      { error: "Escolha a conta de destino." },
      { status: 400 },
    );
  }

  try {
    const content = decodeStatement(await file.arrayBuffer());
    const preview = await buildImportPreview({
      householdId: session.user.householdId,
      accountId,
      filename: file.name,
      content,
    });
    return NextResponse.json(preview);
  } catch (error) {
    if (error instanceof IngestionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("import preview failed", error);
    return NextResponse.json(
      { error: "Falha ao analisar o arquivo. Verifique o formato e tente novamente." },
      { status: 500 },
    );
  }
}
