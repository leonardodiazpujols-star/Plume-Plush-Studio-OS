"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function SetPasswordPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 10) return setError("Use at least 10 characters.");
    const { error } = await createClient().auth.updateUser({ password: pw });
    if (error) return setError(error.message);
    router.replace("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-8">
      <form onSubmit={save} className="flex w-full max-w-[400px] flex-col gap-5">
        <h1 className="font-display text-4xl font-medium">Choose your password</h1>
        <label htmlFor="pw" className="text-xs font-semibold uppercase tracking-[.08em] text-stone">New password</label>
        <input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-[50px] rounded-xl border border-[#DCCFC5] bg-white px-4" />
        {error && <p role="alert" className="text-sm text-onyx-dark">{error}</p>}
        <button className="h-[52px] rounded-full bg-charcoal text-sm font-semibold uppercase tracking-[.08em] text-cream">Save and continue</button>
      </form>
    </main>
  );
}
