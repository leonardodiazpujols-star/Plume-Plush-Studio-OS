export function Placeholder({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-[.18em] text-onyx-dark">{eyebrow}</span>
        <h1 className="font-display text-[34px] font-medium">{title}</h1>
      </header>
      <section className="rounded-[18px] bg-white p-6 text-sm text-stone">{text}</section>
    </>
  );
}
