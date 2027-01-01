import {
  BellIcon,
  BookOpenIcon,
  CalendarBlankIcon,
  CertificateIcon,
  ChatCircleDotsIcon,
  HandHeartIcon,
  HouseIcon,
  MoonIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  SignOutIcon,
  SlidersHorizontalIcon,
  SunIcon,
  UserCircleIcon,
  UserIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { Link, useRouterState } from '@tanstack/react-router';
import type {
  AdminAnalyticsSummary,
  IdentityMe,
  IdentityRole,
  Notice,
} from '@techconnect/contracts';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, initials, read } from '../lib/marketplace-ui';
import { PROFILE_PREFS_EVENT, readProfilePrefs } from '../lib/profile-prefs';
import { useTheme } from '../lib/theme';
import { EditProfileModal } from './edit-profile-modal';
import { BrandMark } from './ui/brand-mark';
import { Button } from './ui/button';
import { RoleBadge, resolvePrimaryRole } from './ui/role-badge';
import { useToast } from './ui/toast';

const navItems = [
  { to: '/', label: 'Home', ariaLabel: 'Home', exact: true, Icon: HouseIcon },
  {
    to: '/tutors',
    label: 'Tutors',
    ariaLabel: 'Find Tutors',
    exact: false,
    Icon: UsersIcon,
  },
  {
    to: '/bookings',
    label: 'Bookings',
    ariaLabel: 'My bookings',
    exact: false,
    Icon: CalendarBlankIcon,
  },
  {
    to: '/resources',
    label: 'Resources',
    ariaLabel: 'Resources',
    exact: false,
    Icon: BookOpenIcon,
  },
  {
    to: '/commons',
    label: 'Commons',
    ariaLabel: 'Commons',
    exact: false,
    Icon: ChatCircleDotsIcon,
  },
] as const;

type PreviewRole = 'learner' | 'tutor' | 'admin';
type IndicatorRect = { left: number; width: number; visible: boolean };

let cachedDesktopIndicator: IndicatorRect = {
  left: 0,
  width: 0,
  visible: false,
};
let cachedMobileIndicator: IndicatorRect = {
  left: 0,
  width: 0,
  visible: false,
};

export function AppHeader({
  isTutor: isTutorProp,
  roles: rolesProp,
}: {
  isTutor?: boolean;
  roles?: IdentityRole[];
}) {
  const { dark, toggleTheme } = useTheme();
  const toast = useToast();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [me, setMe] = useState<IdentityMe | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [openReportsCount, setOpenReportsCount] = useState<number>(0);
  const [previewInfo, setPreviewInfo] = useState<{
    available: boolean;
    role: PreviewRole;
  } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefsTick, setPrefsTick] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const [indicator, setIndicator] = useState<IndicatorRect>(
    cachedDesktopIndicator,
  );
  const [mobileIndicator, setMobileIndicator] = useState<IndicatorRect>(
    cachedMobileIndicator,
  );

  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const navItemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const mobileItemRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const isNavItemActive = useCallback(
    (to: string, exact: boolean) => {
      if (exact) return pathname === to;
      return pathname === to || pathname.startsWith(`${to}/`);
    },
    [pathname],
  );

  const measureIndicator = useCallback(() => {
    const idx = navItems.findIndex((item) =>
      isNavItemActive(item.to, item.exact),
    );
    const activeDesktop = idx >= 0 ? navItemRefs.current[idx] : null;
    if (!activeDesktop) {
      setIndicator((prev) => {
        if (!prev.visible) return prev;
        const next = { ...prev, visible: false };
        cachedDesktopIndicator = next;
        return next;
      });
    } else {
      const left = activeDesktop.offsetLeft;
      const width = activeDesktop.offsetWidth;
      if (width > 0) {
        setIndicator((prev) => {
          if (prev.left === left && prev.width === width && prev.visible) {
            return prev;
          }
          const next = { left, width, visible: true };
          cachedDesktopIndicator = next;
          return next;
        });
      }
    }

    const activeMobile = idx >= 0 ? mobileItemRefs.current[idx] : null;
    if (!activeMobile) {
      setMobileIndicator((prev) => {
        if (!prev.visible) return prev;
        const next = { ...prev, visible: false };
        cachedMobileIndicator = next;
        return next;
      });
    } else {
      const left = activeMobile.offsetLeft;
      const width = activeMobile.offsetWidth;
      if (width > 0) {
        setMobileIndicator((prev) => {
          if (prev.left === left && prev.width === width && prev.visible) {
            return prev;
          }
          const next = { left, width, visible: true };
          cachedMobileIndicator = next;
          return next;
        });
      }
    }
  }, [isNavItemActive]);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator]);

  useEffect(() => {
    const navEl = desktopNavRef.current;
    const mobEl = mobileNavRef.current;
    const raf = requestAnimationFrame(() => measureIndicator());
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measureIndicator())
        : null;
    if (navEl) observer?.observe(navEl);
    if (mobEl) observer?.observe(mobEl);
    for (const el of navItemRefs.current) {
      if (el) observer?.observe(el);
    }
    for (const el of mobileItemRefs.current) {
      if (el) observer?.observe(el);
    }
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) measureIndicator();
      });
    }
    window.addEventListener('resize', measureIndicator);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', measureIndicator);
    };
  }, [measureIndicator]);

  useEffect(() => {
    const onProfileChange = () => {
      setPrefsTick((n) => n + 1);
      setReloadTick((n) => n + 1);
    };
    window.addEventListener(PROFILE_PREFS_EVENT, onProfileChange);
    return () =>
      window.removeEventListener(PROFILE_PREFS_EVENT, onProfileChange);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/preview/role', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; role?: PreviewRole } | null) => {
        if (active && data?.available && data.role) {
          setPreviewInfo({ available: true, role: data.role });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const headerLoadKey = userId ? `${userId}:${reloadTick}` : null;

  useEffect(() => {
    if (!headerLoadKey) {
      setMe(null);
      setNotices([]);
      setOpenReportsCount(0);
      return;
    }
    let active = true;
    Promise.all([
      api.api.identity.me
        .$get()
        .then((r) => read<IdentityMe>(r))
        .catch(() => null),
      api.api.marketplace.notifications
        .$get()
        .then((r) => read<Notice[]>(r))
        .catch(() => null),
    ]).then(async ([person, list]) => {
      if (!active) return;
      if (person) {
        setMe(person);
        if (person.roles.includes('admin')) {
          const stats = await api.api.safety.admin.analytics
            .$get()
            .then((r) => read<AdminAnalyticsSummary>(r))
            .catch(() => null);
          if (active && stats) setOpenReportsCount(stats.openReports);
        } else {
          setOpenReportsCount(0);
        }
      }
      if (Array.isArray(list)) {
        setNotices(list);
      }
    });
    return () => {
      active = false;
    };
  }, [headerLoadKey]);

  useEffect(() => {
    if (!bellOpen && !menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (bellOpen && bellRef.current && !bellRef.current.contains(target)) {
        setBellOpen(false);
      }
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBellOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen, menuOpen]);

  async function markNoticeRead(id: string) {
    try {
      await read(
        await api.api.marketplace.notifications[':id'].read.$put({
          param: { id },
        }),
      );
      setNotices((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, readAt: new Date().toISOString() } : n,
        ),
      );
    } catch {
      toast.error('Could not mark notification as read.');
    }
  }

  async function switchPreviewRole(role: PreviewRole) {
    try {
      const res = await fetch('/api/preview/role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        window.location.reload();
      }
    } catch {
      toast.error('Could not switch preview role.');
    }
  }

  const effectiveRoles = me?.roles ?? rolesProp ?? [];
  const primaryRole = resolvePrimaryRole(effectiveRoles);
  const isTutor = Boolean(isTutorProp || effectiveRoles.includes('tutor'));
  const isAdmin = effectiveRoles.includes('admin');
  const unreadCount = notices.filter((n) => !n.readAt).length;
  const displayName =
    me?.profile?.displayName ?? session.data?.user.name ?? 'Student';
  void prefsTick;
  const prefs = readProfilePrefs(userId);
  const monogram = initials(displayName || 'TC');

  return (
    <>
      <header className="sticky top-0 z-30 bg-[var(--tc-bg)]/90 backdrop-blur-sm transition-colors duration-[var(--dur-med)] [transition-timing-function:var(--ease-ui)] md:pt-4">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="tc-logo-link group flex items-center gap-2.5">
            <BrandMark className="h-8 w-8 transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
            <span className="text-base font-semibold tracking-tight text-[var(--tc-ink)]">
              TechConnect
            </span>
          </Link>

          <nav
            ref={desktopNavRef}
            aria-label="Primary navigation"
            className="relative hidden items-center gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)] md:flex"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-0 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] motion-reduce:transition-none"
              style={{
                width: `${indicator.width}px`,
                transform: `translateX(${indicator.left}px)`,
                opacity: indicator.visible ? 1 : 0,
                transition:
                  'transform var(--dur-med) var(--ease-ui), width var(--dur-med) var(--ease-ui), opacity var(--dur-fast) var(--ease-ui)',
              }}
            />

            {navItems.map(({ to, label, ariaLabel, exact, Icon }, index) => {
              const active = isNavItemActive(to, exact);
              return (
                <Link
                  key={to}
                  ref={(el) => {
                    navItemRefs.current[index] = el;
                  }}
                  to={to}
                  aria-label={ariaLabel}
                  activeOptions={{ exact }}
                  className={
                    active
                      ? 'relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] dark:text-[#18181B]'
                      : 'relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--tc-ink)]'
                  }
                >
                  <Icon className="h-3.5 w-3.5" weight="regular" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                to="/safety"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-ink)] shadow-[var(--tc-shadow)] transition-all duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent)] hover:text-white sm:inline-flex"
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" weight="fill" />
                <span>Moderation</span>
                {openReportsCount > 0 && (
                  <span className="tc-meta-mono rounded-full bg-white/90 px-1.5 py-0.2 text-[10px] font-bold text-[#1D43BC] dark:bg-[#18181B] dark:text-[#9CB6FF]">
                    {openReportsCount}
                  </span>
                )}
              </Link>
            )}

            {!isAdmin && isTutor && (
              <Link
                to="/availability"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--tc-surface)] px-3.5 text-xs font-semibold text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-all duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:inline-flex"
              >
                <SlidersHorizontalIcon
                  className="h-3.5 w-3.5 text-[var(--accent-ink)]"
                  weight="regular"
                />
                <span>Tutor settings</span>
              </Link>
            )}

            {userId && (
              <div ref={bellRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen((v) => !v);
                    setMenuOpen(false);
                  }}
                  aria-label="Notifications"
                  aria-expanded={bellOpen}
                  title="Notifications"
                  className="relative grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:text-[var(--tc-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
                >
                  <BellIcon className="h-4 w-4" weight="regular" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <section
                    aria-label="Notifications dropdown"
                    className="tc-dropdown-enter absolute right-0 top-full z-50 mt-2 w-[310px] rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-4 shadow-2xl sm:w-[340px]"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5">
                      <p className="text-sm font-semibold text-[var(--tc-ink)]">
                        Notifications
                      </p>
                      <span className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                        {unreadCount} unread
                      </span>
                    </div>

                    {notices.length > 0 ? (
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                        {notices.slice(0, 6).map((n) => (
                          <div
                            key={n.id}
                            className="space-y-1.5 rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="flex items-center gap-1.5 font-semibold text-[var(--tc-ink)]">
                                {!n.readAt && (
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                                )}
                                <span>{n.title}</span>
                              </p>
                              {!n.readAt && (
                                <button
                                  type="button"
                                  onClick={() => void markNoticeRead(n.id)}
                                  className="shrink-0 text-[11px] font-semibold text-[var(--accent-ink)] hover:underline"
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                            <p className="text-[var(--tc-muted)]">
                              {n.message}
                            </p>
                            <p className="tc-meta-mono text-[10px] text-[var(--tc-faint)]">
                              {formatManila(n.createdAt)}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-[var(--tc-dashed)] p-4 text-center text-xs text-[var(--tc-muted)]">
                        You&apos;re all caught up on session reminders and
                        replies.
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--tc-border)]/70 pt-2.5 text-xs">
                      <Link
                        to={isAdmin ? '/safety' : '/bookings'}
                        onClick={() => setBellOpen(false)}
                        className="font-semibold text-[var(--accent-ink)] hover:underline"
                      >
                        {isAdmin ? 'Open Admin Moderation →' : 'View all in Bookings →'}
                      </Link>
                      <Link
                        to="/commons"
                        onClick={() => setBellOpen(false)}
                        className="font-medium text-[var(--tc-muted)] hover:text-[var(--tc-ink)]"
                      >
                        Commons
                      </Link>
                    </div>
                  </section>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                dark ? 'Switch to light theme' : 'Switch to dark theme'
              }
              className="grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:text-[var(--tc-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
            >
              {dark ? (
                <SunIcon className="h-4 w-4" weight="regular" />
              ) : (
                <MoonIcon className="h-4 w-4" weight="regular" />
              )}
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setBellOpen(false);
                }}
                aria-label="Account and menu"
                aria-expanded={menuOpen}
                title="Account and menu"
                className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-[#18181B] text-xs font-bold text-white shadow-[var(--tc-shadow)] transition-opacity duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:opacity-90 dark:bg-[#F4F4F5] dark:text-[#18181B]"
              >
                {userId && prefs.avatarDataUrl ? (
                  <img
                    src={prefs.avatarDataUrl}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : userId ? (
                  <span>{monogram}</span>
                ) : (
                  <UserIcon className="h-4 w-4" weight="regular" />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="User menu"
                  className="tc-dropdown-enter absolute right-0 top-full z-50 mt-2 w-72 rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-3.5 shadow-2xl"
                >
                  {userId ? (
                    <div className="mb-2.5 flex items-center gap-3 rounded-2xl bg-[var(--tc-subtle)] p-3">
                      {prefs.avatarDataUrl ? (
                        <img
                          src={prefs.avatarDataUrl}
                          alt={displayName}
                          className="h-10 w-10 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-xs font-bold text-[var(--accent-ink)]">
                          {monogram}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-[var(--tc-ink)]">
                            {displayName}
                          </p>
                          <RoleBadge accountRole={primaryRole} />
                        </div>
                        {prefs.username && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--tc-muted)]">
                            @{prefs.username}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mb-2.5 rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs text-[var(--tc-muted)]">
                      Sign in with your campus account to access bookings and
                      classrooms.
                    </div>
                  )}

                  <div className="space-y-1 text-xs font-medium">
                    {userId && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          setProfileOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--tc-subtle)]"
                      >
                        <PencilSimpleIcon
                          className="h-4 w-4 text-[var(--tc-muted)]"
                          weight="regular"
                        />
                        <span>Edit Profile</span>
                      </button>
                    )}

                    <Link
                      to="/identity"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-2xl px-3 py-2 text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--tc-subtle)]"
                    >
                      <UserCircleIcon
                        className="h-4 w-4 text-[var(--tc-muted)]"
                        weight="regular"
                      />
                      <span>
                        {userId ? 'Account & Verification' : 'Sign in'}
                      </span>
                    </Link>

                    {!isAdmin && isTutor && (
                      <Link
                        to="/availability"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-2xl px-3 py-2 text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--tc-subtle)]"
                      >
                        <CertificateIcon
                          className="h-4 w-4 text-[var(--tc-muted)]"
                          weight="regular"
                        />
                        <span>Tutor settings &amp; Certificates</span>
                      </Link>
                    )}

                    <Link
                      to="/safety"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--tc-subtle)]"
                    >
                      <span className="flex items-center gap-2.5">
                        <ShieldCheckIcon
                          className="h-4 w-4 text-[var(--tc-muted)]"
                          weight="regular"
                        />
                        <span>Safety &amp; Reports</span>
                      </span>
                      {isAdmin && <RoleBadge accountRole="admin" />}
                    </Link>

                    <Link
                      to="/support"
                      search={{ tab: 'app' }}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-2xl px-3 py-2 text-[var(--tc-muted)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]"
                    >
                      <HandHeartIcon className="h-4 w-4" weight="regular" />
                      <span>Support TechConnect</span>
                    </Link>
                  </div>

                  {previewInfo?.available && (
                    <div className="mt-2.5 border-t border-[var(--tc-border)]/70 pt-2.5">
                      <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--tc-faint)]">
                        Preview role
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {(['learner', 'tutor', 'admin'] as const).map(
                          (role) => {
                            const active = previewInfo.role === role;
                            return (
                              <button
                                key={role}
                                type="button"
                                onClick={() => void switchPreviewRole(role)}
                                className={
                                  active
                                    ? 'rounded-full bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold capitalize text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]'
                                    : 'rounded-full bg-[var(--tc-subtle)] px-2 py-1 text-[11px] font-medium capitalize text-[var(--tc-muted)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:text-[var(--tc-ink)]'
                                }
                              >
                                {role}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                  )}

                  {userId && (
                    <div className="mt-2 border-t border-[var(--tc-border)]/70 pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="w-full justify-start text-xs text-[var(--tc-muted)] hover:text-[var(--tc-ink)]"
                        onClick={() => {
                          setMenuOpen(false);
                          void authClient.signOut();
                        }}
                      >
                        <SignOutIcon className="h-3.5 w-3.5" weight="regular" />
                        <span>Sign out</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <nav
        ref={mobileNavRef}
        aria-label="Mobile navigation"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#18181B] p-1.5 shadow-xl dark:bg-[#F4F4F5] md:hidden"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 left-0 rounded-full bg-white dark:bg-[#18181B] motion-reduce:transition-none"
          style={{
            width: `${mobileIndicator.width}px`,
            transform: `translateX(${mobileIndicator.left}px)`,
            opacity: mobileIndicator.visible ? 1 : 0,
            transition:
              'transform var(--dur-med) var(--ease-ui), width var(--dur-med) var(--ease-ui), opacity var(--dur-fast) var(--ease-ui)',
          }}
        />
        {navItems.map(({ to, label, ariaLabel, exact, Icon }, index) => {
          const active = isNavItemActive(to, exact);
          return (
            <Link
              key={to}
              ref={(el) => {
                mobileItemRefs.current[index] = el;
              }}
              to={to}
              aria-label={ariaLabel}
              title={label}
              activeOptions={{ exact }}
              className={
                active
                  ? 'relative z-10 grid h-10 w-12 place-items-center rounded-full text-[#18181B] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] dark:text-white'
                  : 'relative z-10 grid h-10 w-11 place-items-center rounded-full text-zinc-400 transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-white dark:text-zinc-600 dark:hover:text-[#18181B]'
              }
            >
              <Icon className="h-4 w-4" weight="regular" />
            </Link>
          );
        })}
      </nav>

      <EditProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        me={me}
        fallbackName={session.data?.user.name}
        onSaved={() => setReloadTick((n) => n + 1)}
      />
    </>
  );
}
