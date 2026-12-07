import { NextResponse } from "next/server";
import { APP_NAME } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/health: checks the server and the database. Never returns secrets.
 * database: "ok" when the rides table can be read (Part 6 migration applied),
 * "missing_tables" when it can't, "not_configured" before Supabase keys are added.
 */
export async function GET() {
  let database: "ok" | "missing_tables" | "error" | "not_configured" = "not_configured";
  let publicJourneys: number | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { count, error } = await supabase
        .from("rides")
        .select("id", { count: "exact", head: true })
        .in("status", ["open", "full"]);
      if (error) database = /does not exist|schema cache/i.test(error.message) ? "missing_tables" : "error";
      else {
        database = "ok";
        publicJourneys = count ?? 0;
      }
    } catch {
      database = "error";
    }
  }

  return NextResponse.json({
    status: "ok",
    app: APP_NAME,
    supabaseConfigured: isSupabaseConfigured(),
    database,
    publicJourneys,
    time: new Date().toISOString(),
  });
}
