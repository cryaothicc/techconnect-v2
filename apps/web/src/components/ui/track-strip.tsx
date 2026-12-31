import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import type { Subject } from '@techconnect/contracts';
import { useRef } from 'react';

export function TrackFilterStrip({
  subjects,
  selectedId,
  onSelect,
}: {
  subjects: Subject[];
  selectedId: string;
  onSelect: (nextId: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  function scrollStrip(delta: number) {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        aria-label="Scroll tracks left"
        onClick={() => scrollStrip(-240)}
        className="hidden h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)] sm:grid"
      >
        <CaretLeftIcon className="h-3.5 w-3.5" weight="bold" />
      </button>

      <div className="relative min-w-0 flex-1">
        <div
          ref={scrollRef}
          className="tc-scroll-strip flex items-center gap-2 overflow-x-auto py-1 pr-10"
        >
          <button
            type="button"
            onClick={() => onSelect('')}
            className={
              selectedId === ''
                ? 'shrink-0 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                : 'shrink-0 rounded-full bg-[var(--tc-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)]'
            }
          >
            All tracks
          </button>
          {subjects.map((s) => {
            const active = selectedId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelect(active ? '' : s.id)}
                className={
                  active
                    ? 'shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white'
                    : 'shrink-0 rounded-full bg-[var(--tc-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)]'
                }
              >
                {s.name}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--tc-bg)] to-transparent"
        />
      </div>

      <button
        type="button"
        aria-label="Scroll tracks right"
        onClick={() => scrollStrip(240)}
        className="hidden h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)] sm:grid"
      >
        <CaretRightIcon className="h-3.5 w-3.5" weight="bold" />
      </button>
    </div>
  );
}
