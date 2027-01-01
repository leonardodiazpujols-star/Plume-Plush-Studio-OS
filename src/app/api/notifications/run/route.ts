import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { runNotifications } from "@/lib/notify/run";

export const maxDuration = 60;

/** Called by the database scheduler every 10 minutes when something is due. */
export async function POST(req: Request) {
  const db = createAdminClient();
  const { data } = await db.from("notification_private").select("run_key").maybeSingle();
  const given = Buffer.from(req.headers.get("x-run-key") ?? "");
  const want = Buffer.from(data?.run_key ?? "");
  if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) return new NextResponse("Not allowed", { status: 401 });
  return NextResponse.json(await runNotifications(db));
}
