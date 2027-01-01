import { createClient } from "@/lib/supabase/server";
import { requireArea } from "@/lib/session";
import { renderDocument } from "@/lib/document-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireArea("docs");
  const { id } = await params;
  const r = await renderDocument(await createClient(), id);
  if (!r) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(r.pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${r.fileName}"` },
  });
}
