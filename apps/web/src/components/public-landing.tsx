import {
  ArrowRightIcon,
  BookOpenIcon,
  ChalkboardTeacherIcon,
  ChatCircleDotsIcon,
  CheckCircleIcon,
  MoonIcon,
  ShieldCheckIcon,
  SunIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTheme } from '../lib/theme';
import { BrandMark } from './ui/brand-mark';

type PreviewTab = 'classroom' | 'tutors' | 'commons';

const previewTabs: {
  id: PreviewTab;
  label: string;
  Icon: typeof ChalkboardTeacherIcon;
}[] = [
  { id: 'classroom', label: 'Classroom', Icon: ChalkboardTeacherIcon },
  { id: 'tutors', label: 'Tutors', Icon: UsersThreeIcon },
  { id: 'commons', label: 'Commons', Icon: ChatCircleDotsIcon },
];

const steps = [
  {
    num: '01',
    title: 'Pick a track',
    description:
      'Filter across 12 SLSU CIT engineering, electronics, and software tracks by topic.',
  },
  {
    num: '02',
    title: 'Book a peer',
    description:
      'Start an instant 1-on-1 session or reserve an open slot in Asia/Manila time.',
  },
  {
    num: '03',
    title: 'Join the board',
    description:
      'Sketch together on Excalidraw with audio, video, and shared study assets.',
  },
] as const;

const citTracks = [
  'Programming',
  'Software Development',
  'Electronics',
  'Circuit Design',
  'Automotive',
  'Mechanical Systems',
] as const;

export function PublicLanding({
  signedIn = false,
  sessionPending = false,
}: {
  signedIn?: boolean;
  sessionPending?: boolean;
}) {
  const { dark, toggleTheme } = useTheme();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('classroom');

  function scrollToSteps() {
    document
      .getElementById('how-it-works')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="min-h-screen bg-[var(--tc-bg)] text-[var(--tc-ink)]">
      <header className="sticky top-0 z-30 bg-[var(--tc-bg)]/90 backdrop-blur-sm transition-colors duration-[var(--dur-med)] [transition-timing-function:var(--ease-ui)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/welcome" className="tc-logo-link group flex items-center gap-2.5">
            <BrandMark className="h-8 w-8 transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] group-hover:scale-[1.03] motion-reduce:transition-none" />
            <span className="text-base font-semibold tracking-tight text-[var(--tc-ink)]">
              TechConnect
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                dark ? 'Switch to light theme' : 'Switch to dark theme'
              }
              className="grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--tc-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
            >
              {dark ? (
                <SunIcon className="h-4 w-4" weight="regular" />
              ) : (
                <MoonIcon className="h-4 w-4" weight="regular" />
              )}
            </button>

            {sessionPending ? (
              <div className="h-9 w-36" aria-hidden="true" />
            ) : signedIn ? (
              <Link
                to="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--accent-hover)]"
              >
                <span>Go to Dashboard</span>
                <ArrowRightIcon className="h-3.5 w-3.5" weight="bold" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-9 items-center rounded-full px-3.5 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--tc-surface)]"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--accent-hover)]"
                >
                  <span>Get started</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" weight="bold" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="tc-page-enter mx-auto w-full max-w-6xl space-y-14 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <div className="space-y-6">

            <div className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-5xl sm:leading-[1.08]">
                Peer tutoring built for SLSU CIT students.
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-[var(--tc-muted)]">
                Match with verified CIT peer tutors, collaborate on a live
                Excalidraw whiteboard, and review accepted coursework answers in
                one campus workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!sessionPending && (
                <Link
                  to={signedIn ? '/' : '/register'}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-white shadow-sm transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:-translate-y-0.5 hover:bg-[var(--accent-hover)] motion-reduce:transition-none"
                >
                  <span>{signedIn ? 'Go to Dashboard' : 'Get started'}</span>
                  <ArrowRightIcon className="h-4 w-4" weight="bold" />
                </Link>
              )}
              <a
                href="#how-it-works"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSteps();
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-5 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:border-[var(--accent)]/40 hover:text-[var(--accent-ink)]"
              >
                <span>Browse how it works</span>
              </a>
            </div>
          </div>

          <div className="flex flex-col justify-between overflow-hidden rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tc-border)]/70 pb-3">
              <div
                role="tablist"
                aria-label="Product workspace preview"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--tc-subtle)] p-1"
              >
                {previewTabs.map(({ id, label, Icon }) => {
                  const active = previewTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPreviewTab(id)}
                      className={
                        active
                          ? 'inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1 text-xs font-semibold text-white transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] dark:bg-[#F4F4F5] dark:text-[#18181B]'
                          : 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--tc-muted)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--tc-ink)]'
                      }
                    >
                      <Icon className="h-3.5 w-3.5" weight="regular" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                12 CIT tracks
              </span>
            </div>

            <div className="h-[240px] overflow-hidden pt-4">
              <div key={previewTab} className="tc-panel-enter flex h-full flex-col">
                {previewTab === 'classroom' && (
                  <div className="flex h-full flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--tc-ink)]">
                        <span className="h-2 w-2 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                        Embedded Systems Lab Review
                      </span>
                      <span className="tc-meta-mono rounded-full bg-[var(--tc-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--tc-muted)]">
                        49:20
                      </span>
                    </div>
                    <div className="tc-board-stage grid flex-1 grid-cols-2 gap-3 rounded-2xl border border-[var(--tc-border)]/80 p-3.5">
                      <div className="flex flex-col justify-between rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 p-3 shadow-sm">
                        <span className="tc-meta-mono text-[10px] font-semibold text-[var(--accent-ink)]">
                          EXCALIDRAW BOARD
                        </span>
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[var(--tc-ink)]">
                            I2C Pull-Up Sizing
                          </p>
                          <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                            Rp(min) = (Vcc - Vol) / Iol
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col justify-between rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 p-3 shadow-sm">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                          <CheckCircleIcon
                            className="h-3.5 w-3.5"
                            weight="fill"
                          />
                          <span>Live audio + assets</span>
                        </span>
                        <div className="space-y-1.5">
                          <div className="h-2 w-4/5 rounded-full bg-[var(--tc-subtle)]" />
                          <div className="h-2 w-3/5 rounded-full bg-[var(--accent-soft)]" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {previewTab === 'tutors' && (
                  <div className="flex h-full flex-col justify-between gap-2.5">
                    <div className="flex items-center justify-between text-xs text-[var(--tc-muted)]">
                      <span className="truncate">
                        Topic-first directory · Zero demographic filters
                      </span>
                      <span className="tc-meta-mono shrink-0 text-[11px]">
                        Asia/Manila
                      </span>
                    </div>
                    <div className="grid flex-1 grid-cols-2 gap-3">
                      <div className="flex flex-col justify-between rounded-2xl bg-[var(--tc-subtle)] p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-xs font-bold text-[var(--accent-ink)]">
                              AT
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--tc-ink)]">
                                Ada Tutor
                              </p>
                              <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                                ★ 4.9 · 64 hrs
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#15803D] dark:text-[#4ADE80]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                            Instant
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--tc-muted)]">
                          C pointers, recursion, and data structures debugging.
                        </p>
                      </div>

                      <div className="flex flex-col justify-between rounded-2xl bg-[var(--tc-subtle)] p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--tc-surface)] text-xs font-bold text-[var(--tc-ink)]">
                              BS
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--tc-ink)]">
                                Bianca Santos
                              </p>
                              <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                                ★ 5.0 · 52 hrs
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--accent-ink)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                            Scheduled
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--tc-muted)]">
                          Digital logic, KiCad schematics, and breadboard labs.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {previewTab === 'commons' && (
                  <div className="flex h-full flex-col justify-between gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-ink)]">
                        Programming
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">
                        <CheckCircleIcon
                          className="h-3.5 w-3.5"
                          weight="fill"
                        />
                        Accepted answer
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-center space-y-2 rounded-2xl bg-[var(--tc-subtle)] p-4">
                      <p className="text-sm font-semibold text-[var(--tc-ink)]">
                        Pointer arithmetic vs array indexing in C lab 3?
                      </p>
                      <p className="line-clamp-3 text-xs leading-relaxed text-[var(--tc-muted)]">
                        Incrementing an int pointer advances by sizeof(int) (4
                        bytes), so *(ptr + 1) reads the next array element
                        cleanly.
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--tc-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpenIcon
                          className="h-3.5 w-3.5"
                          weight="regular"
                        />
                        Paired with approved Resource Hub reviewers
                      </span>
                      <span className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                        6 helpful
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--tc-border)]/70 pt-3 text-xs text-[var(--tc-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheckIcon
                  className="h-3.5 w-3.5 text-[var(--accent-ink)]"
                  weight="regular"
                />
                <span>Campus-verified · Topic-first matching</span>
              </span>
              <span className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                Zero ads · Zero fees
              </span>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-20 space-y-7 border-t border-[var(--tc-border)] pt-9"
        >
          <div className="grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[var(--tc-border)]">
            {steps.map(({ num, title, description }) => (
              <div
                key={num}
                className="space-y-2 md:px-8 first:md:pl-0 last:md:pr-0"
              >
                <span className="tc-meta-mono block text-xl font-semibold tracking-tight text-[var(--tc-faint)]">
                  {num}
                </span>
                <h2 className="text-base font-semibold text-[var(--tc-ink)]">
                  {title}
                </h2>
                <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
                  {description}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="mr-1 text-xs font-medium text-[var(--tc-faint)]">
              CIT tracks
            </span>
            {citTracks.map((track) => (
              <span
                key={track}
                className="inline-flex items-center rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3 py-1 text-xs font-medium text-[var(--tc-muted)]"
              >
                {track}
              </span>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--tc-border)]/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-[var(--tc-muted)] sm:px-6">
          <p>SLSU CIT Peer Tutoring · Safe, non-commercial campus workspace.</p>
          <p className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
            Asia/Manila · Academic Honor Code
          </p>
        </div>
      </footer>
    </div>
  );
}
