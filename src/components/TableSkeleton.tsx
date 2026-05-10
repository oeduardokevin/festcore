export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white rounded-2xl border overflow-hidden animate-pulse"
         style={{ borderColor: '#EAECF0' }}>
      <div className="px-5 py-3 border-b flex gap-4" style={{ background: '#F7F8FA', borderColor: '#F3F4F6' }}>
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-3 rounded-full flex-1" style={{ background: '#E5E7EB' }} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-5 py-4 border-b flex gap-4 items-center"
             style={{ borderColor: '#F7F8FA' }}>
          <div className="w-9 h-9 rounded-full flex-shrink-0" style={{ background: '#F3F4F6' }} />
          {Array.from({ length: cols - 1 }).map((_, j) => (
            <div key={j} className="h-3 rounded-full flex-1"
                 style={{ background: '#F3F4F6', maxWidth: j === 0 ? 160 : 100 }} />
          ))}
        </div>
      ))}
    </div>
  );
}
