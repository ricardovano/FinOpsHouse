import { NextResponse } from "next/server";
import { z } from "zod";
import { canWrite, getSession } from "@/lib/auth";
import { pluggyErrorResponse } from "@/lib/pluggy/http";
import { linkPluggyItem } from "@/lib/pluggy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  itemId: z.string().trim().min(10).max(80),
});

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

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe o itemId da conexão do Meu Pluggy." },
      { status: 400 },
    );
  }

  try {
    const result = await linkPluggyItem({
      householdId: session.user.householdId,
      userId: session.user.id,
      itemId: parsed.data.itemId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return pluggyErrorResponse(error);
  }
}
