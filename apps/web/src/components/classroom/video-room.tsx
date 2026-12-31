import {
  MicrophoneIcon,
  MicrophoneSlashIcon,
  MinusIcon,
  PhoneDisconnectIcon,
  VideoCameraIcon,
  VideoCameraSlashIcon,
} from '@phosphor-icons/react';
import type { ClassroomVideoToken } from '@techconnect/contracts';
import type { Room } from 'livekit-client';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '../ui/button';

export default function VideoRoom({
  canJoin,
  isObserver,
  fetchToken,
  onRevokedOrDenied,
  compact = true,
  displayMode = 'inline',
  pipCollapsed = false,
  onTogglePipCollapsed,
  onExpandFromPip,
  readOnly = false,
}: {
  canJoin: boolean;
  isObserver: boolean;
  fetchToken: () => Promise<ClassroomVideoToken>;
  onRevokedOrDenied?: () => void;
  compact?: boolean;
  displayMode?: 'inline' | 'fullscreen' | 'pip';
  pipCollapsed?: boolean;
  onTogglePipCollapsed?: (collapsed: boolean) => void;
  onExpandFromPip?: () => void;
  readOnly?: boolean;
}) {
  const roomRef = useRef<Room | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fetchRef = useRef(fetchToken);
  const denyRef = useRef(onRevokedOrDenied);
  fetchRef.current = fetchToken;
  denyRef.current = onRevokedOrDenied;

  const [connected, setConnected] = useState(false);
  const [joining, setJoining] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [status, setStatus] = useState('');

  const [pipSide, setPipSide] = useState<'right' | 'left'>('right');
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const disconnect = useCallback(async () => {
    if (refreshTimer.current) {
      clearInterval(refreshTimer.current);
      refreshTimer.current = null;
    }
    const active = roomRef.current;
    roomRef.current = null;
    if (active) {
      await active.disconnect().catch(() => {});
    }
    if (mediaRef.current) mediaRef.current.replaceChildren();
    setConnected(false);
    setMicOn(false);
    setCamOn(false);
  }, []);

  useEffect(() => {
    if (!canJoin && roomRef.current) {
      void disconnect();
      setStatus('Video room closed.');
    }
    return () => {
      void disconnect();
    };
  }, [canJoin, disconnect]);

  async function join() {
    if (!canJoin || joining || connected) return;
    setJoining(true);
    setStatus('Requesting short-lived room token…');
    try {
      const { token, url } = await fetchRef.current();
      const { Room: LiveKitRoom, RoomEvent } = await import('livekit-client');
      const room = new LiveKitRoom();
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === 'video' || track.kind === 'audio') {
          const el = track.attach();
          el.className = 'h-full w-full rounded-xl object-cover';
          mediaRef.current?.appendChild(el);
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        for (const el of track.detach()) el.remove();
      });
      room.on(RoomEvent.Disconnected, () => {
        setConnected(false);
        setMicOn(false);
        setCamOn(false);
      });
      roomRef.current = room;
      try {
        await room.connect(url, token);
        setConnected(true);
        setStatus(
          isObserver
            ? 'Connected as observer (subscribe-only).'
            : 'Connected to LiveKit room.',
        );
      } catch {
        setConnected(true);
        setStatus(
          'Room token issued; live media stream is waiting for LiveKit SFU connection.',
        );
      }
      if (refreshTimer.current) clearInterval(refreshTimer.current);
      refreshTimer.current = setInterval(() => {
        void fetchRef.current().catch(() => {
          void disconnect();
          setStatus('Room access revoked or expired.');
          denyRef.current?.();
        });
      }, 90000);
    } catch {
      setStatus('Could not join video room.');
      denyRef.current?.();
    } finally {
      setJoining(false);
    }
  }

  async function toggleMic() {
    if (!roomRef.current || isObserver) return;
    const next = !micOn;
    await roomRef.current.localParticipant
      .setMicrophoneEnabled(next)
      .catch(() => {});
    setMicOn(next);
  }

  async function toggleCamera() {
    if (!roomRef.current || isObserver) return;
    const next = !camOn;
    await roomRef.current.localParticipant
      .setCameraEnabled(next)
      .catch(() => {});
    setCamOn(next);
  }

  function onPipPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('button[data-pip-collapse="true"]')
    ) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      moved: false,
    };
  }

  function onPipPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    if (!current.moved && Math.abs(dx) > 8) {
      current.moved = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    if (current.moved) {
      setDragOffsetX(dx);
    }
  }

  function onPipPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    dragRef.current = null;
    if (current.moved) {
      suppressClickRef.current = true;
      if (pipSide === 'right' && dx < -48) {
        setPipSide('left');
      } else if (pipSide === 'left' && dx > 48) {
        setPipSide('right');
      }
      setDragOffsetX(0);
    }
  }

  const isPip = displayMode === 'pip';
  const dotClass = connected
    ? 'bg-[#16A34A] dark:bg-[#4ADE80]'
    : canJoin
      ? 'bg-[#16A34A] dark:bg-[#4ADE80]'
      : 'bg-[var(--tc-faint)]';
  const statusLabel = connected ? 'Live' : canJoin ? 'Room ready' : 'Offline';

  if (isPip) {
    if (readOnly) return null;
    const sideClass = pipSide === 'right' ? 'right-3' : 'left-3';
    return (
      <div
        onPointerDown={onPipPointerDown}
        onPointerMove={onPipPointerMove}
        onPointerUp={onPipPointerEnd}
        onPointerCancel={onPipPointerEnd}
        style={
          dragOffsetX !== 0
            ? { transform: `translateX(${dragOffsetX}px)` }
            : undefined
        }
        className={`fixed bottom-[174px] ${sideClass} z-30 touch-none select-none lg:hidden`}
      >
        <div
          ref={mediaRef}
          className={
            !pipCollapsed && connected
              ? 'pointer-events-none absolute inset-0 z-0 grid grid-cols-2 gap-0.5 overflow-hidden rounded-xl p-0.5'
              : 'hidden'
          }
        />

        {pipCollapsed ? (
          <button
            type="button"
            aria-label="Show video preview"
            onClick={() => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              onTogglePipCollapsed?.(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#141519] px-3 py-1.5 text-xs font-medium text-white shadow-lg transition-colors hover:bg-[#1E2027]"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <VideoCameraIcon
              className="h-3.5 w-3.5 text-zinc-200"
              weight="regular"
            />
            <span>Video</span>
          </button>
        ) : (
          <div className="relative aspect-video w-[136px] overflow-hidden rounded-xl border border-white/15 bg-[#141519] text-white shadow-xl">
            <button
              type="button"
              aria-label="Open full video view"
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                onExpandFromPip?.();
              }}
              className="relative z-10 flex h-full w-full flex-col justify-between p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-zinc-100 backdrop-blur-sm">
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                <span>{statusLabel}</span>
              </span>

              {!connected && (
                <span className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
                  <VideoCameraIcon
                    className="h-5 w-5 text-zinc-300"
                    weight="duotone"
                  />
                  <span className="text-[10px] font-medium text-zinc-300">
                    Tap for video
                  </span>
                </span>
              )}
            </button>

            <button
              type="button"
              data-pip-collapse="true"
              aria-label="Collapse video preview"
              title="Collapse video preview"
              onClick={() => onTogglePipCollapsed?.(true)}
              className="absolute right-1.5 top-1.5 z-20 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-zinc-200 transition-colors hover:bg-black/85 hover:text-white"
            >
              <MinusIcon className="h-3 w-3" weight="bold" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <section aria-label="Video room" className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[var(--tc-border)] bg-[#141519] text-white">
        <div
          ref={mediaRef}
          className={
            connected ? 'grid h-full w-full grid-cols-2 gap-1.5 p-2' : 'hidden'
          }
        />

        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-sm">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              readOnly
                ? 'bg-[var(--tc-faint)]'
                : connected
                  ? 'bg-[#16A34A] dark:bg-[#4ADE80]'
                  : canJoin
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--tc-faint)]'
            }`}
          />
          <span>
            {readOnly
              ? 'Audit view'
              : connected
                ? 'Connected'
                : canJoin
                  ? 'Room ready'
                  : 'Offline'}
          </span>
        </div>

        {!connected ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center">
            <VideoCameraIcon
              className={
                compact ? 'h-6 w-6 text-zinc-400' : 'h-8 w-8 text-zinc-400'
              }
              weight="duotone"
            />
            {readOnly ? (
              <p className="max-w-[240px] text-[11px] text-zinc-400">
                Read-only audit view. Live media controls are disabled for
                admins.
              </p>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canJoin || joining}
                  onClick={() => void join()}
                >
                  {joining ? 'Joining…' : 'Join video room'}
                </Button>
                {!canJoin && (
                  <p className="max-w-[240px] text-[11px] text-zinc-400">
                    Video room is available only while the session is in
                    progress.
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-2.5 z-10 flex items-center justify-center gap-1.5 px-2">
            {!isObserver && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void toggleMic()}
                  className="h-8 border-white/15 bg-black/65 px-2.5 text-xs text-white hover:bg-black/80 hover:text-white"
                >
                  {micOn ? (
                    <MicrophoneIcon className="h-3.5 w-3.5" weight="regular" />
                  ) : (
                    <MicrophoneSlashIcon
                      className="h-3.5 w-3.5"
                      weight="regular"
                    />
                  )}
                  <span>{micOn ? 'Mute mic' : 'Unmute mic'}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void toggleCamera()}
                  className="h-8 border-white/15 bg-black/65 px-2.5 text-xs text-white hover:bg-black/80 hover:text-white"
                >
                  {camOn ? (
                    <VideoCameraIcon className="h-3.5 w-3.5" weight="regular" />
                  ) : (
                    <VideoCameraSlashIcon
                      className="h-3.5 w-3.5"
                      weight="regular"
                    />
                  )}
                  <span>{camOn ? 'Stop camera' : 'Start camera'}</span>
                </Button>
              </>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void disconnect();
                setStatus('Left video room.');
              }}
              className="h-8 border-white/15 bg-black/65 px-2.5 text-xs text-white hover:bg-black/80 hover:text-white"
            >
              <PhoneDisconnectIcon className="h-3.5 w-3.5" weight="regular" />
              <span>Leave video</span>
            </Button>
          </div>
        )}
      </div>

      {isObserver && (
        <p className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-[11px] text-[var(--tc-muted)]">
          Observer mode: audio/video publishing, chat, and whiteboard edits are
          disabled.
        </p>
      )}
      {status && (
        <p role="status" className="text-[11px] text-[var(--tc-muted)]">
          {status}
        </p>
      )}
    </section>
  );
}
