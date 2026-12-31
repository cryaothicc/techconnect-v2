import { HeartIcon, StarIcon } from '@phosphor-icons/react';
import type { TutorCard as TutorCardModel } from '@techconnect/contracts';
import { initials } from '../../lib/marketplace-ui';
import { Button } from '../ui/button';

export type DirectoryTutor = TutorCardModel & {
  rating?: number;
  completedHours?: number;
};

export function TutorCard({
  tutor,
  selected,
  canBook = true,
  onInspect,
  onBook,
  onToggleFavorite,
}: {
  tutor: DirectoryTutor;
  selected: boolean;
  canBook?: boolean;
  onInspect: (tutor: DirectoryTutor) => void;
  onBook: (tutor: DirectoryTutor) => void;
  onToggleFavorite: (tutor: DirectoryTutor) => void;
}) {
  const visibleSubjects = tutor.subjects.slice(0, 2);
  const extraCount = Math.max(0, tutor.subjects.length - 2);
  const isInstant = tutor.accepting && tutor.onlineForInstant;

  const statusPill = isInstant
    ? {
        label: 'Instant',
        dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      }
    : tutor.accepting
      ? {
          label: 'Scheduled',
          dot: 'bg-[var(--accent)]',
        }
      : {
          label: 'Paused',
          dot: 'bg-[#D97706] dark:bg-[#FBBF24]',
        };

  return (
    <article
      className={
        selected
          ? 'flex h-full flex-col rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] ring-2 ring-[var(--accent)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)]'
          : 'flex h-full flex-col rounded-3xl border border-transparent bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:-translate-y-0.5 hover:border-[var(--accent)]/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0'
      }
    >
      <button
        type="button"
        onClick={() => onInspect(tutor)}
        aria-label={`View ${tutor.displayName} details`}
        className="group block space-y-3.5 text-left focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-[var(--tc-border)] bg-[var(--accent-soft)] text-sm font-bold text-[var(--tc-ink)] transition-colors group-hover:border-[var(--accent)]/40"
            >
              <span>{initials(tutor.displayName)}</span>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[var(--tc-ink)] group-hover:text-[var(--accent-ink)]">
                {tutor.displayName}
              </h2>
              <p className="text-xs text-[var(--tc-muted)]">
                {typeof tutor.rating === 'number' &&
                typeof tutor.completedHours === 'number' ? (
                  <span className="inline-flex items-center gap-1">
                    <StarIcon
                      className="h-3.5 w-3.5 text-[var(--accent)]"
                      weight="fill"
                    />
                    <span className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                      {tutor.rating.toFixed(1)}
                    </span>
                    <span className="tc-meta-mono">
                      · {tutor.completedHours} hrs
                    </span>
                  </span>
                ) : (
                  <span>Peer Tutor</span>
                )}
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--tc-muted)]">
            {isInstant ? (
              <span className="relative flex h-1.5 w-1.5">
                <span className="tc-pulse-dot absolute inline-flex h-full w-full rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                <span
                  className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statusPill.dot}`}
                />
              </span>
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${statusPill.dot}`} />
            )}
            {statusPill.label}
          </span>
        </div>

        <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-5 text-[var(--tc-muted)]">
          {tutor.headline}
        </p>

        <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden">
          {visibleSubjects.map((s) => (
            <span
              key={s.id}
              className="truncate rounded-full bg-[var(--tc-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--tc-ink)]"
            >
              {s.name}
            </span>
          ))}
          {extraCount > 0 && (
            <span className="tc-meta-mono shrink-0 rounded-full bg-[var(--tc-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--tc-muted)]">
              +{extraCount}
            </span>
          )}
        </div>
      </button>

      <div className="mt-auto flex items-center gap-2 pt-4">
        {canBook ? (
          <>
            <Button
              className="flex-1"
              variant={isInstant || !tutor.accepting ? 'default' : 'outline'}
              disabled={!tutor.accepting}
              onClick={() => onBook(tutor)}
            >
              Book tutor
            </Button>
            <button
              type="button"
              aria-label={tutor.favorite ? 'Remove favorite' : 'Save favorite'}
              title={tutor.favorite ? 'Remove favorite' : 'Save favorite'}
              onClick={() => onToggleFavorite(tutor)}
              className={
                tutor.favorite
                  ? 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] transition-colors'
                  : 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]'
              }
            >
              <HeartIcon
                weight={tutor.favorite ? 'fill' : 'regular'}
                className="h-4 w-4"
              />
            </button>
          </>
        ) : (
          <Button
            className="flex-1"
            variant="outline"
            onClick={() => onInspect(tutor)}
          >
            Inspect profile
          </Button>
        )}
      </div>
    </article>
  );
}
