"use client";

import { useMemo, useState, useTransition } from "react";
import { AREAS, FLAGS, type Areas, type Flags, type Level, type Profile, type RolePreset } from "@/lib/permissions";
import { inviteUser, removeUser, updateUser, type AccessInput } from "./actions";

const LEVELS: { v: Level; label: string }[] = [
  { v: "none", label: "No access" },
  { v: "view", label: "View" },
  { v: "edit", label: "Edit" },
];

type Draft = AccessInput & { id?: string };

function fromPreset(p: RolePreset, base?: Partial<Draft>): Draft {
  return {
    full_name: base?.full_name ?? "",
    email: base?.email ?? "",
    access_ends: base?.access_ends ?? null,
    id: base?.id,
    role_key: p.key,
    areas: { ...p.areas },
    flags: { ...p.flags },
  };
}

export function UsersManager({ me, canManage, people, presets }: { me: Profile; canManage: boolean; people: Profile[]; presets: RolePreset[] }) {
  const byKey = useMemo(() => Object.fromEntries(presets.map((p) => [p.key, p])), [presets]);
  const starter = byKey["coord"] ?? presets[0];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const superCount = people.filter((p) => p.is_super_admin).length;

  const roleLabel = (p: Profile) => (p.is_super_admin ? "Super admin" : p.role_key ? byKey[p.role_key]?.label ?? p.role_key : "Custom");

  function openInvite() {
    setError(null);
    setDraft(fromPreset(starter));
  }
  function openEdit(p: Profile) {
    setError(null);
    const preset = p.is_super_admin ? byKey["super"] : p.role_key ? byKey[p.role_key] : undefined;
    setDraft({
      id: p.id, full_name: p.full_name, email: p.email, access_ends: p.access_ends,
      role_key: p.is_super_admin ? "super" : p.role_key,
      areas: { ...(preset?.areas ?? {}), ...p.areas } as Areas,
      flags: { ...(preset?.flags ?? {}), ...p.flags } as Flags,
    });
  }
  function save() {
    if (!draft) return;
    setError(null);
    start(async () => {
      const res = draft.id ? await updateUser(draft.id, draft) : await inviteUser(draft);
      if (res.error) setError(res.error);
      else setDraft(null);
    });
  }
  function remove(p: Profile) {
    if (!confirm(`Remove ${p.full_name || p.email}? They'll be signed out everywhere.`)) return;
    start(async () => {
      const res = await removeUser(p.id);
      if (res.error) setError(res.error);
    });
  }

  const card = "flex flex-col gap-4 rounded-[18px] bg-white p-6";
  const h2 = "font-display text-[22px] font-medium";
  const label = "text-xs font-semibold uppercase tracking-[.08em] text-stone";
  const input = "h-[46px] rounded-xl border border-[#DCCFC5] bg-white px-3.5 text-sm";

  const preset = draft?.role_key ? byKey[draft.role_key] : undefined;
  const editCount = draft ? AREAS.filter((a) => draft.areas[a.key] === "edit").length : 0;
  const viewCount = draft ? AREAS.filter((a) => draft.areas[a.key] === "view").length : 0;
  const lockedSuper = !!draft?.id && draft.role_key === "super" && superCount <= 1;

  return (
    <>
      <section className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className={`${h2} flex-auto`}>Team</h2>
          <span className="text-xs text-stone">{people.length} people · {superCount} super admins</span>
          {canManage && (
            <button onClick={openInvite} className="h-11 rounded-full bg-charcoal px-5 text-[13px] font-semibold tracking-[.04em] text-cream">+ Invite user</button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[.08em] text-stone">
                <th className="px-3 py-2.5 font-semibold">Name</th>
                <th className="px-3 py-2.5 font-semibold">Email</th>
                <th className="px-3 py-2.5 font-semibold">Role</th>
                <th className="px-3 py-2.5 font-semibold">Access ends</th>
                <th className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="border-b border-[#F1E9E2] last:border-0">
                  <td className="px-3 py-3.5 font-semibold">{p.full_name || "—"}{p.id === me.id && <span className="ml-2 text-xs font-normal text-stone">(you)</span>}</td>
                  <td className="px-3 py-3.5 text-stone">{p.email}</td>
                  <td className="px-3 py-3.5">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${p.is_super_admin ? "bg-charcoal text-gold" : "bg-cream text-charcoal"}`}>{roleLabel(p)}</span>
                  </td>
                  <td className="px-3 py-3.5 text-stone">{p.access_ends ?? "—"}</td>
                  <td className="px-3 py-3.5 text-right">
                    {canManage && (
                      <div className="flex justify-end gap-2">
                        <button onClick={() => openEdit(p)} className="h-9 rounded-full border border-line px-3.5 text-xs">Edit</button>
                        {p.id !== me.id && <button onClick={() => remove(p)} className="h-9 rounded-full border border-line px-3.5 text-xs text-onyx-dark">Remove</button>}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone">Super admins see and change everything. There must always be at least one, so the last one can&apos;t be removed or downgraded.</p>
        {error && !draft && <p role="alert" className="text-sm text-onyx-dark">{error}</p>}
      </section>

      {draft && (
        <section className={`${card} gap-6`} aria-label={draft.id ? "Edit access" : "Invite a new user"}>
          <div className="flex flex-col gap-1">
            <h2 className={h2}>{draft.id ? `Edit ${draft.full_name || draft.email}` : "Invite a new user"}</h2>
            <p className="text-[13px] text-stone">Pick a starting role, then switch any area on or off.{!draft.id && " They get an email link to set their own password."}</p>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <div className="flex flex-col gap-2"><label htmlFor="nu-name" className={label}>Name</label>
              <input id="nu-name" className={input} value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} /></div>
            <div className="flex flex-col gap-2"><label htmlFor="nu-email" className={label}>Email</label>
              <input id="nu-email" type="email" disabled={!!draft.id} className={`${input} disabled:bg-cream`} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></div>
            <div className="flex flex-col gap-2"><label htmlFor="nu-end" className={label}>Access ends (optional)</label>
              <input id="nu-end" type="date" className={input} value={draft.access_ends ?? ""} onChange={(e) => setDraft({ ...draft, access_ends: e.target.value || null })} /></div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className={label}>Role</span>
            <div role="group" aria-label="Role" className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-2.5">
              {[...presets, null].map((p) => {
                const on = p ? draft.role_key === p.key : draft.role_key === null;
                const disabled = (p?.key === "super" && !me.is_super_admin) || (lockedSuper && p?.key !== "super");
                return (
                  <button key={p?.key ?? "custom"} disabled={disabled} aria-pressed={on}
                    onClick={() => (p ? setDraft(fromPreset(p, draft)) : setDraft({ ...draft, role_key: null }))}
                    className={`flex min-h-[92px] flex-col gap-1.5 rounded-[14px] border px-4 py-3.5 text-left disabled:opacity-40 ${on ? "border-charcoal bg-charcoal text-cream" : "border-[#DCCFC5] bg-white"}`}>
                    <span className="text-sm font-semibold">{p?.label ?? "Custom"}</span>
                    <span className={`text-xs leading-relaxed ${on ? "text-[#D9CFC4]" : "text-stone"}`}>{p?.description ?? "Start from a role and change any area."}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="flex min-w-0 flex-[3_1_460px] flex-col gap-2.5">
              <span className={label}>Areas they can open</span>
              <div className="overflow-hidden rounded-[14px] border border-line">
                {AREAS.map((a) => (
                  <div key={a.key} className="flex flex-wrap items-center gap-3 border-b border-[#F1E9E2] px-3.5 py-2.5 last:border-0">
                    <div className="flex flex-[1_1_180px] flex-col gap-0.5"><span className="text-sm font-semibold">{a.label}</span><span className="text-xs text-stone">{a.hint}</span></div>
                    <div role="group" aria-label={`${a.label} access`} className="flex gap-1 rounded-full bg-cream p-1">
                      {LEVELS.map((l) => {
                        const on = draft.areas[a.key] === l.v;
                        return (
                          <button key={l.v} aria-pressed={on} disabled={draft.role_key === "super"}
                            onClick={() => setDraft({ ...draft, role_key: null, areas: { ...draft.areas, [a.key]: l.v } })}
                            className={`min-h-9 rounded-full px-3 text-xs ${on ? (l.v === "none" ? "bg-white font-semibold text-onyx-dark" : "bg-charcoal font-semibold text-cream") : "text-charcoal"}`}>
                            {l.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-2.5">
              <span className={label}>Sensitive permissions</span>
              <div className="overflow-hidden rounded-[14px] border border-line">
                {FLAGS.map((f) => {
                  const on = !!draft.flags[f.key];
                  const disabled = draft.role_key === "super" || (f.key === "users" && !me.is_super_admin);
                  return (
                    <div key={f.key} className="flex items-center gap-3 border-b border-[#F1E9E2] px-3.5 py-3 last:border-0">
                      <div className="flex flex-1 flex-col gap-0.5"><span className="text-sm font-semibold">{f.label}</span><span className="text-xs text-stone">{f.hint}</span></div>
                      <button role="switch" aria-checked={on} aria-label={f.label} disabled={disabled}
                        onClick={() => setDraft({ ...draft, role_key: null, flags: { ...draft.flags, [f.key]: !on } })}
                        className={`relative h-7 w-12 flex-none rounded-full disabled:opacity-50 ${on ? "bg-onyx" : "bg-[#D9CFC4]"}`}>
                        <span aria-hidden className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-[left] ${on ? "left-[23px]" : "left-[3px]"}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
              {preset && (
                <div className="flex flex-col gap-2 rounded-[14px] bg-cream p-4">
                  <span className="text-xs font-semibold uppercase tracking-[.08em] text-onyx-dark">Suggested for {preset.label}</span>
                  <p className="text-[13px] leading-relaxed">{preset.advice}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <span className="flex-[1_1_260px] text-[13px] text-stone">
              {draft.role_key === "super" ? "Full access to everything." : `Can edit ${editCount} areas, view ${viewCount}, hidden from ${AREAS.length - editCount - viewCount}.`}
            </span>
            {error && <span role="alert" className="w-full text-sm text-onyx-dark">{error}</span>}
            <button onClick={() => setDraft(null)} className="h-11 rounded-full border border-line bg-white px-5 text-[13px]">Cancel</button>
            <button onClick={save} disabled={pending} className="h-11 rounded-full bg-charcoal px-5 text-[13px] font-semibold tracking-[.04em] text-cream disabled:opacity-60">
              {pending ? "Saving…" : draft.id ? "Save changes" : "Send invite"}
            </button>
          </div>
        </section>
      )}

      <section className={card}>
        <h2 className={h2}>Always on, for everyone</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4 text-[13px] leading-relaxed">
          <p><strong>Change history.</strong> Every edit is saved with who made it and when.</p>
          <p><strong>Bank detail log.</strong> Each time someone opens an artist&apos;s bank details, it&apos;s recorded.</p>
          <p><strong>Hidden, not greyed.</strong> Areas set to No access disappear from that person&apos;s menu.</p>
          <p><strong>Instant removal.</strong> Removing a user signs them out on every device.</p>
        </div>
      </section>
    </>
  );
}
