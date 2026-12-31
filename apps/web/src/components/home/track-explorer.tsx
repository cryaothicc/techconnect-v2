import {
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

      <div className="relative mt-4">
        <div className="tc-scroll-strip flex items-center gap-2.5 overflow-x-auto pb-1 pr-8">
          {items.map((track) => (
            <Link
              key={track.slug}
              to="/tutors"
              search={track.id ? { subjectId: track.id } : {}}
              className="group inline-flex shrink-0 items-center gap-2.5 rounded-full border border-[var(--tc-border)]/80 bg-[var(--tc-subtle)]/75 py-1.5 pl-1.5 pr-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent)]/40 hover:bg-[var(--tc-subtle)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <TactileIcon
                icon={track.Icon}
                accent="neutral"
                size="sm"
                shape="orb"
                interactive
                className="text-[var(--accent-ink)]"
              />
              <span className="whitespace-nowrap text-xs font-semibold text-[var(--tc-ink)]">
                {track.name}
              </span>
              {track.count > 0 && (
                <span className="tc-meta-mono rounded-full bg-[var(--tc-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--tc-muted)]">
                  {track.count}
                </span>
              )}
            </Link>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--tc-surface)] to-transparent"
        />
      </div>
    </section>
  );
}
