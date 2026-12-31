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
import { TactileIcon } from '../ui/tactile-icon';

const fallbackSubjects: {
  slug: string;
  name: string;
  Icon: Icon;
}[] = [
  { slug: 'programming', name: 'Programming', Icon: CodeIcon },
  {
    slug: 'software-development',
    name: 'Software Development',
    Icon: StackIcon,
  },
  { slug: 'electronics', name: 'Electronics', Icon: LightningIcon },
  { slug: 'circuit-design', name: 'Circuit Design', Icon: CpuIcon },
  { slug: 'automotive', name: 'Automotive', Icon: CarIcon },
  { slug: 'mechanical-systems', name: 'Mechanical Systems', Icon: GearSixIcon },
  { slug: 'garments', name: 'Garments', Icon: TShirtIcon },
  { slug: 'fashion-design', name: 'Fashion Design', Icon: PaletteIcon },
  {
    slug: 'industrial-design',
    name: 'Industrial Design',
    Icon: PencilRulerIcon,
  },
  { slug: 'manufacturing', name: 'Manufacturing', Icon: FactoryIcon },
  {
    slug: 'quality-control',
    name: 'Quality Control',
    Icon: CheckSquareOffsetIcon,
  },
  { slug: 'project-management', name: 'Project Management', Icon: KanbanIcon },
];

export function TrackExplorer({
  subjects,
  subjectCounts,
}: {
  subjects: Subject[];
  subjectCounts: Record<string, number>;
}) {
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

  return (
    <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
          Explore tracks
        </h2>
        <span className="tc-meta-mono text-xs text-[var(--tc-faint)]">
          12 CIT tracks
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((track) => (
          <Link
            key={track.slug}
            to="/tutors"
            search={track.id ? { subjectId: track.id } : {}}
            className="group flex min-w-0 items-center justify-between gap-2.5 rounded-2xl border border-[var(--tc-border)]/70 bg-[var(--tc-subtle)]/70 p-2.5 transition-all duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--accent)]/40 hover:bg-[var(--tc-subtle)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <TactileIcon
                icon={track.Icon}
                accent="neutral"
                size="sm"
                interactive
                className="text-[var(--accent-ink)]"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--tc-ink)]">
                  {track.name}
                </p>
                <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                  {track.count > 0 ? `${track.count} active` : 'Open directory'}
                </p>
              </div>
            </div>
            <ArrowUpRightIcon
              className="h-3.5 w-3.5 shrink-0 text-[var(--tc-faint)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)] motion-reduce:transition-none"
              weight="regular"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
