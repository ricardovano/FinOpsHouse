import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { pluggyErrorResponse } from "@/lib/pluggy/http";
import { listAvailablePluggyItems } from "@/lib/pluggy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const items = await listAvailablePluggyItems({
      householdId: session.user.householdId,
    });
    return NextResponse.json({ items });
  } catch (error) {
    return pluggyErrorResponse(error);
  }
}
