import { NextResponse } from "next/server";
import { z } from "zod";
import { canWrite, getSession } from "@/lib/auth";
import { publishHouseholdEvent } from "@/lib/events";
import { pluggyErrorResponse } from "@/lib/pluggy/http";
import {
  summarizeSyncResults,
  syncAllPluggyConnections,
  syncPluggyConnection,
} from "@/lib/pluggy/service";
import { revalidateFinance } from "@/lib/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({ connectionId: z.string().trim().min(5).max(60).optional() })
  .optional();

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
    body = undefined;
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const connectionId = parsed.data?.connectionId;

  try {
    if (!connectionId) {
      return NextResponse.json(
        await syncAllPluggyConnections({
          householdId: session.user.householdId,
          userId: session.user.id,
        }),
      );
    }

    const result = await syncPluggyConnection({
      householdId: session.user.householdId,
      userId: session.user.id,
      connectionId,
    });

    if (result.created + result.updated > 0) {
      publishHouseholdEvent(session.user.householdId, {
        type: "import.completed",
        message: `${result.accountName}: ${result.created} nova(s) e ${result.updated} atualizada(s).`,
      });
    }
    revalidateFinance();

    return NextResponse.json({
      results: [result],
      totals: summarizeSyncResults([result]),
    });
  } catch (error) {
    return pluggyErrorResponse(error);
  }
}
