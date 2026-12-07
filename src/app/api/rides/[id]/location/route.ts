import { NextResponse } from "next/server";
import { getRideLocation } from "@/lib/db/location";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET /api/rides/:id/location: the latest shared position, or null. Row Level Security limits who sees it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ location: null }, { status: 404 });
  const location = await getRideLocation(id);
  return NextResponse.json({ location }, { headers: { "Cache-Control": "no-store" } });
}
