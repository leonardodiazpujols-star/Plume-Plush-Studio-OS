"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteRecord } from "@/app/actions/records";
import { btn } from "./ui";

export function DeleteButton({ table, id, label = "Delete this?", text = "Remove" }: { table: Parameters<typeof deleteRecord>[0]; id: string; label?: string; text?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} className={btn.danger} onClick={() => {
      if (!confirm(label)) return;
      start(async () => {
        const res = await deleteRecord(table, id);
        if (res.error) alert(res.error);
        router.refresh();
      });
    }}>{pending ? "…" : text}</button>
  );
}
