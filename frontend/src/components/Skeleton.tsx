export function SkeletonLine({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`ms-skeleton ${className}`} aria-hidden="true" />;
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading monitoring dashboard">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <SkeletonLine className="h-7 w-64" />
          <SkeletonLine className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <SkeletonLine className="h-10 w-36" />
          <SkeletonLine className="h-10 w-36" />
        </div>
      </div>

      <div className="ms-surface grid grid-cols-2 divide-y sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0" style={{ borderColor: "var(--border-subtle)" }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-2 p-4">
            <SkeletonLine className="h-3 w-20" />
            <SkeletonLine className="h-7 w-24" />
            <SkeletonLine className="h-3 w-16" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="ms-surface space-y-3 p-5 xl:col-span-2">
          <SkeletonLine className="h-4 w-56" />
          <SkeletonLine className="h-[260px] w-full" />
        </div>
        <div className="ms-surface space-y-3 p-5">
          <SkeletonLine className="h-4 w-36" />
          <SkeletonLine className="h-[260px] w-full" />
        </div>
      </div>
    </div>
  );
}

export function TableRowsSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c} className="px-4 py-3.5">
              <SkeletonLine className={`h-4 ${c === 0 ? "w-24" : c === 1 ? "w-36" : "w-16"}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
