import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { getUserDeckAndCards, saveUserDeck } from "@/server/services/cipher";
import type { CardId } from "@/domain/shared/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DeckUpdateSchema = z.object({
  deckCardIds: z.array(z.string().min(1).max(32)).max(12),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const data = await getUserDeckAndCards(auth.user.id);
  return NextResponse.json(data, { status: 200 });
}

async function handleSaveDeck(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = DeckUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid deck payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await saveUserDeck(
    auth.user.id,
    parsed.data.deckCardIds as CardId[],
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json({ deckCardIds: result.deckCardIds }, { status: 200 });
}

export async function PUT(req: Request) {
  return handleSaveDeck(req);
}

export async function PATCH(req: Request) {
  return handleSaveDeck(req);
}
