import {
  ArrowUpRightIcon,
  CarIcon,
  CheckSquareOffsetIcon,
  CodeIcon,
  CpuIcon,
  FactoryIcon,
  GearSixIcon,
  type Icon,
  KanbanIcon,
  LightningIcon,
  PaletteIcon,
  PencilRulerIcon,
  StackIcon,
  TShirtIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { Subject } from '@techconnect/contracts';
import { useState } from 'react';
import { TactileIcon } from '../ui/tactile-icon';

const fallbackSubjects: {
  slug: string;
  name: string;
  Icon: Icon;
}[] = [
  {
    slug: 'programming',
    name: 'Programming',
    Icon: CodeIcon,
  },
  {
    slug: 'software-development',
    name: 'Software Development',
    Icon: StackIcon,
  },
  {
    slug: 'electronics',
    name: 'Electronics',
    Icon: LightningIcon,
  },
  {
    slug: 'circuit-design',
    name: 'Circuit Design',
    Icon: CpuIcon,
  },
  {
    slug: 'automotive',
    name: 'Automotive',
    Icon: CarIcon,
  },
  {
    slug: 'mechanical-systems',
    name: 'Mechanical Systems',
    Icon: GearSixIcon,
  },
  {
    slug: 'garments',
    name: 'Garments',
    Icon: TShirtIcon,
  },
  {
    slug: 'fashion-design',
    name: 'Fashion Design',
    Icon: PaletteIcon,
  },
  {
    slug: 'industrial-design',
    name: 'Industrial Design',
    Icon: PencilRulerIcon,
  },
  {
    slug: 'manufacturing',
    name: 'Manufacturing',
    Icon: FactoryIcon,
  },
  {
    slug: 'quality-control',
    name: 'Quality Control',
    Icon: CheckSquareOffsetIcon,
  },
  {
    slug: 'project-management',
    name: 'Project Management',
    Icon: KanbanIcon,
  },
];

export function TrackExplorer({
  subjects,
  subjectCounts,
}: {
  subjects: Subject[];
  subjectCounts: Record<string, number>;
}) {
  const [expanded, setExpanded] = useState(false);
  const bySlug = new Map(subjects.map((s) => [s.slug, s]));
  const items = fallbackSubjects.map((item) => {
    const matched = bySlug.get(item.slug);
    const id = matched?.id;
    const count = id ? (subjectCounts[id] ?? 0) : 0;
    return {
      slug: item.slug,
      name: matched?.name ?? item.name,
      id,
      count,
      Icon: item.Icon,
    };
  });

  const visibleItems = expanded ? items : items.slice(0, 6);

  return (
    <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
          Explore tracks
        </h2>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="shrink-0 whitespace-nowrap rounded-full bg-[var(--tc-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:bg-[var(--tc-hover)]"
        >
          {expanded ? 'Show top 6' : 'Explore all 12'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visibleItems.map((track) => (
          <Link
            key={track.slug}
            to="/tutors"
            search={track.id ? { subjectId: track.id } : {}}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--tc-border)]/80 bg-[var(--tc-subtle)]/75 p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent)]/40 hover:bg-[var(--tc-subtle)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <TactileIcon
                icon={track.Icon}
                accent="neutral"
                size="md"
                interactive
                className="text-[var(--accent-ink)]"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug text-[var(--tc-ink)]">
                  {track.name}
                </p>
                <p className="mt-0.5 text-xs text-[var(--tc-muted)]">
                  {track.count > 0 ? (
                    <>
                      <span className="tc-meta-mono font-medium">
                        {track.count}
                      </span>{' '}
                      {track.count === 1 ? 'tutor' : 'tutors'}
                    </>
                  ) : (
                    'Browse'
                  )}
                </p>
              </div>
            </div>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)] motion-reduce:transition-none">
              <ArrowUpRightIcon className="h-3.5 w-3.5" weight="regular" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
