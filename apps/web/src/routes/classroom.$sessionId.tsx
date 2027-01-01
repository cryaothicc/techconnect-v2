import {
  ArrowLeftIcon,
  ArrowsClockwiseIcon,
  ChatCircleDotsIcon,
  CheckCircleIcon,
  ClockIcon,
  MoonIcon,
  PaperclipIcon,
  PenNibIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
  SidebarSimpleIcon,
  SunIcon,
  VideoCameraIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  ClassroomAsset,
  ClassroomBoard,
  ClassroomInfo,
  ClassroomLog,
  ClassroomMessage,
  ClassroomObserver,
  ClassroomReview,
  ClassroomVideoToken,
  IdentityMe,
  SentTipItem,
  TipMethodItem,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import BoardCanvas from '../components/classroom/board-canvas';
import {
  CompletedSessionForms,
  ObserverControls,
  SessionAssetsPanel,
  SessionChatPanel,
} from '../components/classroom/studio-panels';
import VideoRoom from '../components/classroom/video-room';
import { BrandMark } from '../components/ui/brand-mark';
import { Button } from '../components/ui/button';
import { Modal } from '../components/ui/modal';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';
import { useTheme } from '../lib/theme';

export const Route = createFileRoute('/classroom/$sessionId')({
  component: ClassroomPage,
});

type RailTab = 'chat' | 'assets' | 'session';
type MobileTab = 'board' | 'video' | 'chat' | 'assets';

function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function classroomStatusDot(status: ClassroomInfo['status']) {
  if (status === 'in_progress') {
    return {
      label: 'Live',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: true,
    };
  }
  if (status === 'confirmed') {
    return {
      label: 'Confirmed',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: false,
    };
  }
  if (status === 'completed') {
    return {
      label: 'Completed',
      dot: 'bg-[var(--accent)]',
      pulse: false,
    };
  }
  return {
    label: status,
    dot: 'bg-[#D97706] dark:bg-[#FBBF24]',
    pulse: false,
  };
}

function ClassroomPage() {
  const { sessionId } = Route.useParams();
  const toast = useToast();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const { dark, toggleTheme } = useTheme();

  const [rawInfo, setInfo] = useState<ClassroomInfo | null>(null);
  const [previewAvailable, setPreviewAvailable] = useState(false);
  const [previewEnded, setPreviewEnded] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [denied, setDenied] = useState(false);
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [revision, setRevision] = useState(0);

  const [observers, setObservers] = useState<ClassroomObserver[]>([]);
  const [messages, setMessages] = useState<ClassroomMessage[]>([]);
  const [board, setBoard] = useState<ClassroomBoard | null>(null);
  const [assets, setAssets] = useState<ClassroomAsset[]>([]);
  const [logs, setLogs] = useState<ClassroomLog[]>([]);
  const [reviews, setReviews] = useState<ClassroomReview[]>([]);
  const [alreadyTipped, setAlreadyTipped] = useState(false);
  const [tipMethods, setTipMethods] = useState<TipMethodItem[]>([]);
  const [tipModalMethod, setTipModalMethod] = useState<TipMethodItem | null>(
    null,
  );
  const [tipQrUrl, setTipQrUrl] = useState<string | null>(null);
  const [tipBusy, setTipBusy] = useState(false);

  const [railTab, setRailTab] = useState<RailTab>('chat');
  const [mobileTab, setMobileTab] = useState<MobileTab>('board');
  const [pipCollapsed, setPipCollapsed] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [observerOpen, setObserverOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const boardReloadRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(mq.matches);
    const onChange = (event: MediaQueryListEvent) =>
      setIsDesktop(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const loadKey = userId ? `${userId}:${sessionId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setInfo(null);
      setDenied(false);
      return;
    }
    let active = true;
    async function loadAll() {
      try {
        const [currentInfo, person] = await Promise.all([
          read<ClassroomInfo>(
            await api.api.classroom[':id'].$get({ param: { id: sessionId } }),
          ),
          api.api.identity.me
            .$get()
            .then((r) => read<IdentityMe>(r))
            .catch(() => null),
        ]);
        if (!active) return;
        setInfo(currentInfo);
        setMe(person);
        setLoadedAt(Date.now());
        setNowTick(Date.now());
        setDenied(false);

        const isAdminRole = Boolean(person?.roles.includes('admin'));
        const isParticipant = currentInfo.role !== 'observer';
        const canReadMetadata = isParticipant || isAdminRole;
        const isCompleted = currentInfo.status === 'completed';
        const canCheckTips =
          !isAdminRole &&
          currentInfo.role === 'learner' &&
          currentInfo.tutorId !== userId &&
          isCompleted;
        const [
          msgList,
          boardData,
          obsList,
          assetList,
          logList,
          reviewList,
          sentTipList,
        ] = await Promise.all([
          read<ClassroomMessage[]>(
            await api.api.classroom[':id'].messages.$get({
              param: { id: sessionId },
            }),
          ),
          read<ClassroomBoard | null>(
            await api.api.classroom[':id'].whiteboard.$get({
              param: { id: sessionId },
            }),
          ),
          isParticipant
            ? read<ClassroomObserver[]>(
                await api.api.classroom[':id'].observers.$get({
                  param: { id: sessionId },
                }),
              )
            : Promise.resolve([]),
          canReadMetadata
            ? read<ClassroomAsset[]>(
                await api.api.classroom[':id'].assets.$get({
                  param: { id: sessionId },
                }),
              )
            : Promise.resolve([]),
          canReadMetadata && isCompleted
            ? read<ClassroomLog[]>(
                await api.api.classroom[':id'].logs.$get({
                  param: { id: sessionId },
                }),
              )
            : Promise.resolve([]),
          canReadMetadata && isCompleted
            ? read<ClassroomReview[]>(
                await api.api.classroom[':id'].reviews.$get({
                  param: { id: sessionId },
                }),
              )
            : Promise.resolve([]),
          canCheckTips
            ? api.api.safety.tips.sent
                .$get()
                .then((r) => read<SentTipItem[]>(r))
                .catch(() => [] as SentTipItem[])
            : Promise.resolve([] as SentTipItem[]),
        ]);
        if (!active) return;
        setMessages(msgList);
        setBoard(boardData ?? { version: 0, elements: [], grid: false });
        setObservers(obsList);
        setAssets(assetList);
        setLogs(logList);
        setReviews(reviewList);
        setAlreadyTipped(
          Array.isArray(sentTipList) &&
            sentTipList.some((t) => t.sessionId === sessionId),
        );
      } catch {
        if (active) {
          setInfo(null);
          setDenied(true);
        }
      }
    }
    void loadAll();
    const poll = setInterval(() => {
      if (active) setRevision((n) => n + 1);
    }, 10000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [loadKey, sessionId]);

  useEffect(() => {
    setPreviewEnded(false);
  }, [sessionId]);

  useEffect(() => {
    if (!userId) {
      setPreviewAvailable(false);
      return;
    }
    let active = true;
    fetch('/api/preview/role', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { available?: boolean } | null) => {
        if (active && data?.available) setPreviewAvailable(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const info: ClassroomInfo | null =
    previewEnded && rawInfo
      ? {
          ...rawInfo,
          status: 'completed',
          canWriteMessages: false,
          canWriteWhiteboard: false,
          canJoinVideo: false,
        }
      : rawInfo;

  const isAdmin = Boolean(me?.roles.includes('admin'));
  const canTipSession = Boolean(
    info &&
      !isAdmin &&
      info.role === 'learner' &&
      info.tutorId !== userId &&
      info.status === 'completed',
  );
  const serverNowMs = info
    ? new Date(info.serverNow).getTime() + Math.max(0, nowTick - loadedAt)
    : 0;
  const endsAtMs = info ? new Date(info.endsAt).getTime() : 0;
  const msRemaining = info ? Math.max(0, endsAtMs - serverNowMs) : 0;
  const isEnded = Boolean(
    info &&
      (['completed', 'cancelled', 'no_show', 'dropped'].includes(info.status) ||
        msRemaining <= 0),
  );
  const showTimeoutWarning =
    Boolean(info) &&
    !isEnded &&
    info?.status === 'in_progress' &&
    msRemaining > 0 &&
    msRemaining <= 5 * 60 * 1000 &&
    !warningDismissed;

  async function run(fn: () => Promise<void>, okMessage = 'Updated.') {
    try {
      await fn();
      toast.success(okMessage);
      setRevision((n) => n + 1);
    } catch {
      toast.error('Action could not be completed.');
      setRevision((n) => n + 1);
    }
  }

  async function requestObserverAccess() {
    await run(async () => {
      await read(
        await api.api.classroom[':id'].observers.request.$post({
          param: { id: sessionId },
        }),
      );
    }, 'Observer request submitted. Waiting for both learner and tutor approval.');
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get('body') ?? '').trim();
    if (!body) return;
    await run(async () => {
      await read(
        await api.api.classroom[':id'].messages.$post({
          param: { id: sessionId },
          json: { body },
        }),
      );
      form.reset();
    }, 'Message sent.');
  }

  async function uploadAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('file');
    if (!(file instanceof File) || file.size === 0) return;
    await run(async () => {
      await read(
        await api.api.classroom[':id'].assets.$post({
          param: { id: sessionId },
          form: { file },
        }),
      );
      form.reset();
    }, 'Asset uploaded.');
  }

  async function downloadAsset(assetId: string) {
    try {
      const result = await read<{ url: string }>(
        await api.api.classroom[':id'].assets[':assetId'].$get({
          param: { id: sessionId, assetId },
        }),
      );
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.warning('Asset download unavailable.');
    }
  }

  async function saveLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(async () => {
      await read(
        await api.api.classroom[':id'].logs.$put({
          param: { id: sessionId },
          json: {
            topicsCovered: String(data.get('topicsCovered') ?? ''),
            accomplishments:
              String(data.get('accomplishments') ?? '').trim() || null,
            homework: String(data.get('homework') ?? '').trim() || null,
            nextSteps: String(data.get('nextSteps') ?? '').trim() || null,
          },
        }),
      );
    }, 'Session log saved.');
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const tags = data.getAll('tags').map(String);
    await run(async () => {
      await read(
        await api.api.classroom[':id'].reviews.$post({
          param: { id: sessionId },
          json: {
            rating: Number(data.get('rating')),
            comment: String(data.get('comment') ?? '').trim() || null,
            tags,
          },
        }),
      );
    }, 'Review submitted.');
  }

  function toggleObservers(allow: boolean) {
    void run(async () => {
      await read(
        await api.api.classroom[':id'].observers.settings.$put({
          param: { id: sessionId },
          json: { allow },
        }),
      );
    }, 'Observer setting updated.');
  }

  function handleObserverDecision(
    targetUserId: string,
    decision: 'approve' | 'revoke',
  ) {
    void run(
      async () => {
        await read(
          await api.api.classroom[':id'].observers[':userId'].$post({
            param: { id: sessionId, userId: targetUserId },
            json: { decision },
          }),
        );
      },
      decision === 'approve' ? 'Observer approved.' : 'Observer revoked.',
    );
  }

  async function startSessionTip() {
    if (!info) return;
    setTipBusy(true);
    try {
      const list = await read<TipMethodItem[]>(
        await api.api.safety.tips.methods[':tutorId'].$get({
          param: { tutorId: info.tutorId },
        }),
      );
      setTipMethods(list);
      const primary = list.find((m) => m.isPrimary) ?? list[0] ?? null;
      if (!primary) {
        toast.warning('This tutor has not configured a QR Ph tip method yet.');
        return;
      }
      setTipModalMethod(primary);
      setTipQrUrl(null);
      if (primary.hasQr) {
        const res = await read<{ url: string }>(
          await api.api.safety.tips.methods[':tutorId'][':methodId'].qr.$post({
            param: { tutorId: primary.tutorId, methodId: primary.id },
          }),
        );
        setTipQrUrl(res.url);
      }
    } catch {
      toast.error('Could not load tutor tip methods.');
    } finally {
      setTipBusy(false);
    }
  }

  async function submitSessionTip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tipModalMethod || !info) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      tutorId: tipModalMethod.tutorId,
      sessionId: info.id,
      tipMethodId: tipModalMethod.id,
      isAnonymous: data.get('anonymous') === 'on',
      amount: Number(data.get('amount')),
      referenceCode: String(data.get('referenceCode') ?? '').trim() || null,
    };
    await run(async () => {
      await read(
        await api.api.safety.tips.$post({
          form: { payload: JSON.stringify(payload) },
        }),
      );
      form.reset();
      setAlreadyTipped(true);
      setTipModalMethod(null);
      setTipQrUrl(null);
    }, 'Tip recorded directly for the tutor.');
  }

  const statusMeta = info ? classroomStatusDot(info.status) : null;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[var(--tc-bg)]">
      <header className="relative z-30 flex h-[52px] shrink-0 items-center justify-between gap-1 border-b border-[var(--tc-border)] bg-[var(--tc-surface)] px-2 sm:gap-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/"
            aria-label="TechConnect Home"
            className="tc-logo-link flex shrink-0 items-center"
          >
            <BrandMark className="h-6 w-6" />
          </Link>

          {isAdmin ? (
            <Link
              to="/safety"
              search={{ tab: 'admin' }}
              aria-label="Back to Admin Session History"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)] sm:px-2"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" weight="regular" />
              <span className="hidden sm:inline">Back</span>
            </Link>
          ) : (
            <Link
              to="/bookings"
              aria-label="Back to bookings"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)] sm:px-2"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" weight="regular" />
              <span className="hidden sm:inline">Back</span>
            </Link>
          )}

          <span
            aria-hidden="true"
            className="hidden h-4 w-px bg-[var(--tc-border)] sm:block"
          />

          <h1 className="whitespace-nowrap text-[13px] font-semibold tracking-tight text-[var(--tc-ink)] sm:text-sm">
            {isEnded ? 'Session Summary' : 'Classroom'}
          </h1>

          {info && !isEnded && (
            <span className="hidden rounded-full bg-[var(--tc-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--tc-muted)] md:inline-flex">
              {info.role}
            </span>
          )}

          {statusMeta && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--tc-ink)] sm:gap-1.5 sm:text-xs">
              {statusMeta.pulse ? (
                <span className="relative flex h-1.5 w-1.5">
                  <span className="tc-pulse-dot absolute inline-flex h-full w-full rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                  />
                </span>
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                />
              )}
              <span>{statusMeta.label}</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-center">
          {!isEnded && info?.status === 'in_progress' && (
            <div className="inline-flex items-center gap-1 rounded-full bg-[var(--tc-subtle)] px-2 py-1 text-[11px] text-[var(--tc-muted)] sm:gap-1.5 sm:px-3 sm:text-xs">
              <ClockIcon
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]"
                weight="regular"
              />
              <span className="hidden sm:inline">Remaining:</span>
              <strong className="tc-meta-mono text-[var(--tc-ink)]">
                {msRemaining > 0
                  ? formatCountdown(msRemaining)
                  : 'Session time ended'}
              </strong>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {!isAdmin && !isEnded && info && info.role !== 'observer' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs sm:px-3"
              onClick={() => {
                if (info.role === 'tutor' && info.status === 'in_progress') {
                  void run(async () => {
                    await read(
                      await api.api.marketplace.bookings[':id'].actions.$post({
                        param: { id: sessionId },
                        json: { action: 'complete' },
                      }),
                    );
                  }, 'Session completed. Opened Session Summary.');
                  return;
                }
                if (previewAvailable) {
                  setPreviewEnded(true);
                  setObserverOpen(false);
                  toast.info('Switched to completed Session Summary preview.');
                  return;
                }
                setEndConfirmOpen(true);
              }}
            >
              End session
            </Button>
          )}

          {!isEnded && info && !isAdmin && info.role !== 'observer' && (
            <div className="relative">
              <button
                type="button"
                aria-label="Observer mode"
                aria-expanded={observerOpen}
                title="Observer mode"
                onClick={() => setObserverOpen((v) => !v)}
                className={
                  observerOpen || info.allowObservers
                    ? 'relative grid h-8 w-8 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] transition-colors'
                    : 'relative grid h-8 w-8 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]'
                }
              >
                <ShieldCheckIcon className="h-4 w-4" weight="regular" />
                {info.allowObservers && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                )}
              </button>

              {observerOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-4 shadow-xl sm:w-80">
                  <ObserverControls
                    info={info}
                    observers={observers}
                    onToggleAllow={toggleObservers}
                    onDecision={handleObserverDecision}
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="grid h-8 w-8 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]"
          >
            {dark ? (
              <SunIcon className="h-4 w-4" weight="regular" />
            ) : (
              <MoonIcon className="h-4 w-4" weight="regular" />
            )}
          </button>

          {!isEnded && info && !isAdmin && (
            <button
              type="button"
              aria-label="Reload board"
              title="Reload board"
              onClick={() => void boardReloadRef.current?.()}
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]"
            >
              <ArrowsClockwiseIcon className="h-4 w-4" weight="regular" />
            </button>
          )}

          {!isEnded && info && (
            <button
              type="button"
              aria-label={
                railCollapsed ? 'Show inspector rail' : 'Hide inspector rail'
              }
              title={
                railCollapsed ? 'Show inspector rail' : 'Hide inspector rail'
              }
              onClick={() => setRailCollapsed((v) => !v)}
              className="hidden h-8 w-8 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)] lg:grid"
            >
              <SidebarSimpleIcon className="h-4 w-4" weight="regular" />
            </button>
          )}
        </div>
      </header>

      {showTimeoutWarning && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="timeout-warning-title"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
        >
          <div className="max-w-md space-y-4 rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-6 text-[var(--tc-ink)] shadow-2xl">
            <h2
              id="timeout-warning-title"
              className="text-xl font-bold tracking-tight"
            >
              5-minute session timeout warning
            </h2>
            <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
              This session ends in{' '}
              <span className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                {formatCountdown(msRemaining)}
              </span>{' '}
              ({info ? formatManila(info.endsAt) : ''} Asia/Manila). Video and
              whiteboard edits will lock when time expires.
            </p>
            <Button type="button" onClick={() => setWarningDismissed(true)}>
              Acknowledge
            </Button>
          </div>
        </div>
      )}

      {!userId && (
        <main className="grid flex-1 place-items-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
            <h2 className="text-xl font-bold text-[var(--tc-ink)]">
              Classroom
            </h2>
            <p className="mt-2 text-sm text-[var(--tc-muted)]">
              <Link
                to="/identity"
                className="font-semibold text-[var(--accent-ink)] underline"
              >
                Sign in
              </Link>{' '}
              to enter the classroom.
            </p>
          </div>
        </main>
      )}

      {userId && denied && !info && (
        <main className="grid flex-1 place-items-center p-6">
          <section className="w-full max-w-md space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
            <h2 className="text-xl font-bold text-[var(--tc-ink)]">
              Classroom
            </h2>
            <p className="text-sm text-[var(--tc-muted)]">
              Classroom access denied or observer approval is still pending both
              learner and tutor consent.
            </p>
            <Button type="button" onClick={() => void requestObserverAccess()}>
              Request observer access
            </Button>
          </section>
        </main>
      )}

      {info && isEnded && (
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 md:py-8">
          <div className="mx-auto max-w-5xl space-y-6">
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--accent-ink)]">
                  Read-only post-session summary
                </p>
                <h2 className="text-xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-2xl">
                  Session ended · {info.status}
                </h2>
                <p className="tc-meta-mono text-xs text-[var(--tc-muted)]">
                  {formatManila(info.startsAt)} – {formatManila(info.endsAt)} ·
                  Asia/Manila
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {previewEnded && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewEnded(false)}
                  >
                    Resume live session
                  </Button>
                )}
                {!isAdmin && (
                  <Link
                    to="/safety"
                    search={{ targetType: 'tutoring_session', targetId: info.id }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]"
                  >
                    <ShieldWarningIcon className="h-3.5 w-3.5" weight="regular" />
                    <span>Report issue</span>
                  </Link>
                )}
                {isAdmin ? (
                  <Link
                    to="/safety"
                    search={{ tab: 'admin' }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <ArrowLeftIcon className="h-3.5 w-3.5" weight="bold" />
                    <span>Back to Session History</span>
                  </Link>
                ) : (
                  <Link
                    to="/bookings"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <ArrowLeftIcon className="h-3.5 w-3.5" weight="bold" />
                    <span>Back to Bookings</span>
                  </Link>
                )}
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
              <div className="space-y-6">
                {canTipSession && (
                  <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                          <QrCodeIcon className="h-5 w-5" weight="regular" />
                        </span>
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--tc-ink)]">
                            Tip your tutor (optional)
                          </h3>
                          <p className="text-xs text-[var(--tc-muted)]">
                            Direct QR Ph appreciation with zero platform
                            commissions.
                          </p>
                        </div>
                      </div>
                      {alreadyTipped ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tc-subtle)] px-3 py-1.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">
                          <CheckCircleIcon className="h-4 w-4" weight="fill" />
                          <span>Tipped</span>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={tipBusy}
                          onClick={() => void startSessionTip()}
                        >
                          <QrCodeIcon
                            className="h-3.5 w-3.5"
                            weight="regular"
                          />
                          <span>{tipBusy ? 'Loading…' : 'Tip tutor'}</span>
                        </Button>
                      )}
                    </div>
                  </section>
                )}

                {(info.role !== 'observer' || isAdmin) &&
                  info.status === 'completed' && (
                    <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                      <div className="mb-3">
                        <h3 className="text-base font-semibold text-[var(--tc-ink)]">
                          {isAdmin
                            ? 'Session wrap-up & ratings (read-only)'
                            : 'Session wrap-up & rating'}
                        </h3>
                        <p className="text-xs text-[var(--tc-muted)]">
                          {isAdmin
                            ? 'Read-only session log and rating metadata.'
                            : 'Save your session log notes and rate how the session went.'}
                        </p>
                      </div>
                      <CompletedSessionForms
                        logs={logs}
                        reviews={reviews}
                        readOnly={isAdmin}
                        onSaveLog={saveLog}
                        onSubmitReview={submitReview}
                      />
                    </section>
                  )}

                {info.status !== 'completed' && (
                  <section className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/80 p-6 text-xs text-[var(--tc-muted)]">
                    This session ended without completion ({info.status}). Live
                    video and whiteboard editing are locked.
                  </section>
                )}
              </div>

              <div className="space-y-6">
                {(info.role !== 'observer' || isAdmin) && (
                  <section className="rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)]">
                    <h3 className="px-2 pb-1 text-sm font-semibold text-[var(--tc-ink)]">
                      Shared files
                    </h3>
                    <SessionAssetsPanel
                      assets={assets}
                      canUpload={false}
                      onUpload={() => {}}
                      onDownload={(id) => void downloadAsset(id)}
                    />
                  </section>
                )}

                <section className="flex max-h-[420px] flex-col overflow-hidden rounded-3xl bg-[var(--tc-surface)] shadow-[var(--tc-shadow)]">
                  <div className="border-b border-[var(--tc-border)] px-5 py-3">
                    <h3 className="text-sm font-semibold text-[var(--tc-ink)]">
                      Session transcript
                    </h3>
                  </div>
                  <SessionChatPanel
                    messages={messages}
                    canWrite={false}
                    onSend={() => {}}
                  />
                </section>
              </div>
            </div>
          </div>

          <Modal
            open={Boolean(tipModalMethod)}
            onClose={() => {
              setTipModalMethod(null);
              setTipQrUrl(null);
            }}
            title={
              tipModalMethod
                ? `Tip via ${tipModalMethod.displayLabel}`
                : 'Tip tutor'
            }
            eyebrow="Direct QR Ph tip"
            maxWidthClass="max-w-md"
            footer={
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setTipModalMethod(null);
                    setTipQrUrl(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" form="session-tip-form">
                  Record tip
                </Button>
              </div>
            }
          >
            {tipModalMethod && (
              <form
                id="session-tip-form"
                onSubmit={submitSessionTip}
                className="grid gap-3.5"
              >
                {tipMethods.length > 1 && (
                  <p className="text-xs text-[var(--tc-muted)]">
                    Using {tipModalMethod.displayLabel} (
                    {tipModalMethod.provider})
                  </p>
                )}
                {tipQrUrl && (
                  <img
                    src={tipQrUrl}
                    alt="Tutor QR Ph"
                    className="mx-auto max-h-52 rounded-2xl border border-[var(--tc-border)] bg-white p-2"
                  />
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                    Amount (PHP)
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      min="1"
                      max="100000"
                      required
                      className="tc-meta-mono h-10 rounded-xl px-3.5 text-sm"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                    Reference code (optional)
                    <input
                      name="referenceCode"
                      maxLength={80}
                      className="h-10 rounded-xl px-3.5 text-sm"
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
                  <input
                    type="checkbox"
                    name="anonymous"
                    className="accent-[var(--accent)]"
                  />
                  <span>
                    Send anonymously (hides your identity from the tutor)
                  </span>
                </label>
              </form>
            )}
          </Modal>
        </main>
      )}

      {info && !isEnded && (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div
              className={
                mobileTab === 'board'
                  ? 'min-w-0 flex-1'
                  : 'hidden min-w-0 flex-1 lg:block'
              }
            >
              {board && (
                <BoardCanvas
                  initial={board}
                  readOnly={
                    !info.canWriteWhiteboard || msRemaining <= 0 || isAdmin
                  }
                  reloadRef={boardReloadRef}
                  save={async (scene, version) => {
                    const res = await read<{ version: number }>(
                      await api.api.classroom[':id'].whiteboard.$put({
                        param: { id: sessionId },
                        json: { ...scene, version },
                      }),
                    );
                    return res.version;
                  }}
                  load={async () => {
                    const next = await read<ClassroomBoard | null>(
                      await api.api.classroom[':id'].whiteboard.$get({
                        param: { id: sessionId },
                      }),
                    );
                    return next ?? { version: 0, elements: [], grid: false };
                  }}
                />
              )}
            </div>

            {!isDesktop && (
              <div
                className={
                  mobileTab === 'video'
                    ? 'flex flex-1 flex-col justify-center bg-[var(--tc-surface)] p-4'
                    : ''
                }
              >
                <VideoRoom
                  canJoin={info.canJoinVideo && msRemaining > 0 && !isAdmin}
                  isObserver={info.role === 'observer'}
                  readOnly={isAdmin}
                  compact={false}
                  displayMode={mobileTab === 'video' ? 'fullscreen' : 'pip'}
                  pipCollapsed={pipCollapsed}
                  onTogglePipCollapsed={setPipCollapsed}
                  onExpandFromPip={() => setMobileTab('video')}
                  fetchToken={async () =>
                    read<ClassroomVideoToken>(
                      await api.api.classroom[':id'].join.$post({
                        param: { id: sessionId },
                      }),
                    )
                  }
                  onRevokedOrDenied={() => setRevision((n) => n + 1)}
                />
              </div>
            )}

            {!isDesktop && mobileTab !== 'board' && mobileTab !== 'video' && (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--tc-surface)]">
                {mobileTab === 'chat' && (
                  <SessionChatPanel
                    messages={messages}
                    canWrite={info.canWriteMessages && !isAdmin}
                    onSend={sendMessage}
                  />
                )}

                {mobileTab === 'assets' && (
                  <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                    {(info.role !== 'observer' || isAdmin) && (
                      <SessionAssetsPanel
                        assets={assets}
                        canUpload={info.canWriteMessages && !isAdmin}
                        onUpload={uploadAsset}
                        onDownload={(id) => void downloadAsset(id)}
                      />
                    )}
                    {info.role !== 'observer' &&
                      info.status === 'completed' && (
                        <div className="p-3">
                          <CompletedSessionForms
                            logs={logs}
                            reviews={reviews}
                            readOnly={isAdmin}
                            onSaveLog={saveLog}
                            onSubmitReview={submitReview}
                          />
                        </div>
                      )}
                  </div>
                )}
              </div>
            )}

            {isDesktop && !railCollapsed && (
              <aside className="flex min-h-0 w-[340px] shrink-0 flex-col border-l border-[var(--tc-border)] bg-[var(--tc-surface)]">
                <div className="shrink-0 border-b border-[var(--tc-border)] p-3">
                  <VideoRoom
                    canJoin={info.canJoinVideo && msRemaining > 0 && !isAdmin}
                    isObserver={info.role === 'observer'}
                    readOnly={isAdmin}
                    fetchToken={async () =>
                      read<ClassroomVideoToken>(
                        await api.api.classroom[':id'].join.$post({
                          param: { id: sessionId },
                        }),
                      )
                    }
                    onRevokedOrDenied={() => setRevision((n) => n + 1)}
                  />
                </div>

                <div className="shrink-0 border-b border-[var(--tc-border)] bg-[var(--tc-bg)]/50 p-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'chat', label: 'Chat' },
                        { id: 'assets', label: 'Assets' },
                        { id: 'session', label: 'Session' },
                      ] as const
                    ).map((t) => {
                      const active = railTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setRailTab(t.id)}
                          className={
                            active
                              ? 'rounded-full bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                              : 'rounded-full px-3 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]'
                          }
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  {railTab === 'chat' && (
                    <SessionChatPanel
                      messages={messages}
                      canWrite={info.canWriteMessages && !isAdmin}
                      onSend={sendMessage}
                    />
                  )}

                  {railTab === 'assets' &&
                    (info.role !== 'observer' || isAdmin ? (
                      <SessionAssetsPanel
                        assets={assets}
                        canUpload={info.canWriteMessages && !isAdmin}
                        onUpload={uploadAsset}
                        onDownload={(id) => void downloadAsset(id)}
                      />
                    ) : (
                      <p className="p-4 text-xs text-[var(--tc-muted)]">
                        Session asset uploads are disabled in observer mode.
                      </p>
                    ))}

                  {railTab === 'session' && (
                    <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
                      <div className="space-y-1.5 rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs">
                        <p className="font-semibold text-[var(--tc-ink)]">
                          Role: {info.role} · Status: {info.status}
                        </p>
                        <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                          {formatManila(info.startsAt)} –{' '}
                          {formatManila(info.endsAt)} · Asia/Manila
                        </p>
                      </div>

                      {info.role !== 'observer' && !isAdmin && (
                        <ObserverControls
                          info={info}
                          observers={observers}
                          onToggleAllow={toggleObservers}
                          onDecision={handleObserverDecision}
                        />
                      )}

                      {info.role !== 'observer' &&
                        info.status === 'completed' && (
                          <CompletedSessionForms
                            logs={logs}
                            reviews={reviews}
                            readOnly={isAdmin}
                            onSaveLog={saveLog}
                            onSubmitReview={submitReview}
                          />
                        )}
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>

          <nav
            aria-label="Classroom sections"
            className="grid h-14 shrink-0 grid-cols-4 gap-1 border-t border-[var(--tc-border)] bg-[var(--tc-surface)] px-2 py-1.5 lg:hidden"
          >
            {(
              [
                { id: 'board', label: 'Board', Icon: PenNibIcon },
                { id: 'video', label: 'Video', Icon: VideoCameraIcon },
                { id: 'chat', label: 'Chat', Icon: ChatCircleDotsIcon },
                { id: 'assets', label: 'Assets', Icon: PaperclipIcon },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileTab(id)}
                  className={
                    active
                      ? 'flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#18181B] text-[11px] font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                      : 'flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium text-[var(--tc-muted)]'
                  }
                >
                  <Icon className="h-4 w-4" weight="regular" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </main>
      )}
      <Modal
        open={endConfirmOpen}
        onClose={() => setEndConfirmOpen(false)}
        title="End active session?"
        subtitle="Leaving the classroom closes live audio, video, and whiteboard editing."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEndConfirmOpen(false)}
            >
              Keep session
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEndConfirmOpen(false);
                void run(async () => {
                  await read(
                    await api.api.marketplace.bookings[':id'].actions.$post({
                      param: { id: sessionId },
                      json: { action: 'drop' },
                    }),
                  );
                }, 'Session ended.');
              }}
            >
              End session
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
          Both participants will be transitioned out of the live classroom into
          the read-only summary.
        </p>
      </Modal>
    </div>
  );
}
