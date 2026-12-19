"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError("That email and password don't match.");
    router.replace("/");
    router.refresh();
  }

  async function forgot() {
    if (!email) return setError("Type your email first, then click Forgot password.");
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/set-password`,
    });
    if (error) return setError(error.message);
    setNotice("Check your inbox for a link to set a new password.");
  }

  const input = "h-[50px] rounded-xl border border-[#DCCFC5] bg-white px-4 text-[15px]";
  const label = "text-xs font-semibold uppercase tracking-[.08em] text-stone";

  return (
    <div className="flex min-h-screen flex-wrap">
      <section className="flex min-h-[420px] flex-[1_1_480px] flex-col justify-between gap-12 bg-charcoal p-14 text-cream">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-[14px] bg-cream">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Plume & Plush monogram" className="h-[52px] w-[52px] object-contain" />
          </div>
          <span className="text-[11px] uppercase tracking-[.28em] text-gold">Studio OS</span>
        </div>
        <div className="flex max-w-[520px] flex-col gap-5">
          <p className="font-display text-[52px] leading-[1.1] tracking-[.02em]">Plume &amp; Plush</p>
          <div aria-hidden className="h-px w-[120px] bg-gold" />
          <p className="text-[13px] uppercase tracking-[.28em] text-[#D9CFC4]">Crafted for the exceptional</p>
        </div>
        <p className="text-[11px] uppercase tracking-[.3em] text-gold">Dubai · London · Paris · Milan</p>
      </section>
      <main className="flex flex-[1_1_480px] items-center justify-center px-8 py-14">
        <form onSubmit={signIn} className="flex w-full max-w-[400px] flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-4xl font-medium">Welcome back</h1>
            <p className="text-sm text-stone">Sign in with your own account.</p>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className={label}>Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor="pw" className={label}>Password</label>
              <button type="button" onClick={forgot} className="text-[13px] text-onyx-dark hover:text-charcoal">Forgot password?</button>
            </div>
            <input id="pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </div>
          {error && <p role="alert" className="text-sm text-onyx-dark">{error}</p>}
          {notice && <p role="status" className="text-sm text-stone">{notice}</p>}
          <button disabled={busy} className="h-[52px] rounded-full bg-charcoal text-sm font-semibold uppercase tracking-[.08em] text-cream disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="text-center text-[13px] text-stone">New team member? Ask an admin for an invite.</p>
        </form>
      </main>
    </div>
  );
}
