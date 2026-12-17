interface LoadingStateProps {
  rows?: number;
  label?: string;
}

export function LoadingState({ rows = 5, label = 'Loading telemetry records…' }: LoadingStateProps) {
  return (
    <div className="p-6 flex flex-col gap-3" role="status" aria-label={label}>
      <div className="h-4 w-48 rounded-[6px] bg-noc-surface animate-pulse mb-1" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-10 rounded-[8px] bg-noc-surface/80 border border-noc-border-subtle animate-pulse"
        />
      ))}
    </div>
  );
}
