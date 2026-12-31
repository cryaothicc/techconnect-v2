import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  ChalkboardTeacherIcon,
  CheckCircleIcon,
  MoonIcon,
  ShieldCheckIcon,
  SunIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useTheme } from '../lib/theme';
import { BrandMark } from './ui/brand-mark';
import { TactileIcon } from './ui/tactile-icon';

const highlights = [
  {
    title: 'Verified peer tutors',
    description:
      'Discover SLSU CIT tutors by subject track or topic—instant help or scheduled 1-on-1 slots in Manila time.',
    Icon: UsersThreeIcon,
  },
  {
    title: 'Live Excalidraw classroom',
    description:
      'Sketch schematics, trace algorithms, share assets, and hop into audio or video in one focused studio.',
    Icon: ChalkboardTeacherIcon,
  },
  {
    title: 'Async Commons & Resources',
    description:
      'Ask coursework questions, bookmark accepted peer answers, and download approved reviewer packs.',
    Icon: BookOpenIcon,
  },
] as const;

export function PublicLanding({
  signedIn = false,
  sessionPending = false,
}: {
  signedIn?: boolean;
  sessionPending?: boolean;
}) {
  const { dark, toggleTheme } = useTheme();

  function scrollToHighlights() {
    document
      .getElementById('how-it-works')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="min-h-screen bg-[var(--tc-bg)] text-[var(--tc-ink)]">
      <header className="sticky top-0 z-30 bg-[var(--tc-bg)]/90 backdrop-blur-sm transition-colors duration-[var(--dur-med)] [transition-timing-function:var(--ease-ui)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/welcome" className="group flex items-center gap-2.5">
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

      <main className="tc-page-enter mx-auto w-full max-w-6xl space-y-16 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3 py-1 text-xs font-medium text-[var(--tc-muted)] shadow-[var(--tc-shadow)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              <span>SLSU College of Industrial Technology</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-5xl sm:leading-[1.08]">
                Peer tutoring built for SLSU CIT students.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[var(--tc-muted)]">
                Match with verified CIT peer tutors, collaborate on a live
                Excalidraw whiteboard, and share track notes in one campus
                workspace.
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
                  scrollToHighlights();
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-5 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:border-[var(--accent)]/40 hover:text-[var(--accent-ink)]"
              >
                <span>Browse how it works</span>
              </a>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="hidden overflow-hidden rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] md:block"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--tc-border)]/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                  <span className="text-xs font-semibold text-[var(--tc-ink)]">
                    Embedded Systems Lab Review
                  </span>
                </div>
                <span className="tc-meta-mono rounded-full bg-[var(--tc-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--tc-muted)]">
                  49:20
                </span>
              </div>

              <div className="tc-board-stage relative h-44 rounded-2xl border border-[var(--tc-border)]/80 p-4">
                <div className="grid h-full grid-cols-2 gap-3">
                  <div className="flex flex-col justify-between rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 p-3 shadow-sm">
                    <span className="tc-meta-mono text-[10px] font-semibold text-[var(--accent-ink)]">
                      WHITEBOARD NODE
                    </span>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[var(--tc-ink)]">
                        I2C Pull-Up Calculation
                      </p>
                      <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                        Rp(min) = (Vcc - Vol) / Iol
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col justify-between rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)]/95 p-3 shadow-sm">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                      <CheckCircleIcon className="h-3.5 w-3.5" weight="fill" />
                      <span>Session live</span>
                    </span>
                    <div className="space-y-1.5">
                      <div className="h-2 w-4/5 rounded-full bg-[var(--tc-subtle)]" />
                      <div className="h-2 w-3/5 rounded-full bg-[var(--accent-soft)]" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--tc-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheckIcon
                    className="h-3.5 w-3.5 text-[var(--accent-ink)]"
                    weight="regular"
                  />
                  <span>Campus-verified · Topic-first matching</span>
                </span>
                <span className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                  12 CIT tracks
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-2xl">
                Built for calm, focused study sessions
              </h2>
              <p className="mt-1 text-sm text-[var(--tc-muted)]">
                Everything from finding a peer tutor to saving session notes in
                one place.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {highlights.map(({ title, description, Icon }) => (
              <article
                key={title}
                className="group space-y-3 rounded-3xl border border-transparent bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:-translate-y-0.5 hover:border-[var(--accent)]/30 motion-reduce:transition-none"
              >
                <TactileIcon
                  icon={Icon}
                  accent="neutral"
                  size="md"
                  interactive
                  className="text-[var(--accent-ink)]"
                />
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-[var(--tc-ink)]">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
                    {description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--tc-border)]/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-[var(--tc-muted)] sm:px-6">
          <p>SLSU CIT Peer Tutoring · Safe, non-commercial campus workspace.</p>
          <Link
            to="/support"
            search={{ tab: 'app' }}
            className="inline-flex items-center gap-1 font-semibold text-[var(--tc-ink)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--accent-ink)]"
          >
            <span>Support TechConnect</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
          </Link>
        </div>
      </footer>
    </div>
  );
}
