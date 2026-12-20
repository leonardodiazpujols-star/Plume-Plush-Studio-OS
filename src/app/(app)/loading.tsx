// Shown the instant you click a menu item, while the page's data loads
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex animate-pulse flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="h-3 w-20 rounded bg-[#E9E0D8]" />
        <div className="h-9 w-64 rounded bg-[#E9E0D8]" />
      </div>
      <div className="h-px w-full bg-line" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-[14px] bg-[#EFE7DF]" />)}
      </div>
      <div className="h-72 rounded-[14px] bg-[#EFE7DF]" />
    </div>
  );
}
