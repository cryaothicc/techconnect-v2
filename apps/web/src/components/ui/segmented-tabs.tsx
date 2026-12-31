export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function SegmentedTabs<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-start gap-3">
      <div
        role="tablist"
        aria-label={label}
        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)]"
      >
        {items.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={
                active
                  ? 'inline-flex items-center gap-2 rounded-full bg-[#18181B] px-4 py-1.5 text-xs font-semibold text-white transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] dark:bg-[#F4F4F5] dark:text-[#18181B]'
                  : 'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]'
              }
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={
                    active
                      ? 'tc-meta-mono text-[11px] opacity-80'
                      : 'tc-meta-mono text-[11px] text-[var(--tc-faint)]'
                  }
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
