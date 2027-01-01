import { CaretDownIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import type {
  ClassroomAsset,
  ClassroomInfo,
  ClassroomLog,
  ClassroomMessage,
  ClassroomObserver,
  ClassroomReview,
} from '@techconnect/contracts';
import type { FormEvent } from 'react';
import { formatManila } from '../../lib/marketplace-ui';
import { Button } from '../ui/button';

export const reviewTagOptions = [
  { id: 'clear_explanations', label: 'Clear explanations' },
  { id: 'prepared', label: 'Prepared' },
  { id: 'helpful_feedback', label: 'Helpful feedback' },
  { id: 'respectful', label: 'Respectful' },
  { id: 'on_time', label: 'On time' },
] as const;

export function ObserverControls({
  info,
  observers,
  onToggleAllow,
  onDecision,
}: {
  info: ClassroomInfo;
  observers: ClassroomObserver[];
  onToggleAllow: (allow: boolean) => void;
  onDecision: (userId: string, decision: 'approve' | 'revoke') => void;
}) {
  return (
    <section className="space-y-3" aria-label="Observer mode">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--tc-ink)]">
          Observer mode
        </h3>
        {['confirmed', 'in_progress'].includes(info.status) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onToggleAllow(!info.allowObservers)}
            className="h-8 px-3 text-xs"
          >
            {info.allowObservers ? 'Disable observers' : 'Allow observers'}
          </Button>
        )}
      </div>

      <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
        Observers are {info.allowObservers ? 'enabled' : 'disabled (default)'}.
        Both learner and tutor must approve before an observer can view.
      </p>

      {observers.map((o) => {
        const alreadyApproved =
          info.role === 'learner'
            ? Boolean(o.learnerApprovedAt)
            : Boolean(o.tutorApprovedAt);
        return (
          <div
            key={o.userId}
            className="space-y-2 rounded-2xl bg-[var(--tc-subtle)] p-3"
          >
            <div>
              <p className="text-xs font-semibold text-[var(--tc-ink)]">
                {o.userId} · {o.status}
              </p>
              <p className="tc-meta-mono mt-0.5 text-[11px] text-[var(--tc-muted)]">
                Learner:{' '}
                {o.learnerApprovedAt
                  ? formatManila(o.learnerApprovedAt)
                  : 'Pending'}{' '}
                · Tutor:{' '}
                {o.tutorApprovedAt
                  ? formatManila(o.tutorApprovedAt)
                  : 'Pending'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {o.status === 'pending' && !alreadyApproved && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onDecision(o.userId, 'approve')}
                  className="h-8 px-3 text-xs"
                >
                  Approve observer
                </Button>
              )}
              {(o.status === 'pending' || o.status === 'approved') && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onDecision(o.userId, 'revoke')}
                  className="h-8 px-3 text-xs"
                >
                  Revoke observer
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function SessionChatPanel({
  messages,
  canWrite,
  onSend,
}: {
  messages: ClassroomMessage[];
  canWrite: boolean;
  onSend: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section aria-label="Session chat" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {messages.map((m) => (
          <article
            key={m.id}
            className="rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5"
          >
            <p className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
              {m.senderId} · {formatManila(m.createdAt)}
            </p>
            <p className="mt-1 text-sm text-[var(--tc-ink)]">{m.body}</p>
          </article>
        ))}
        {!messages.length && (
          <div className="rounded-2xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-subtle)]/50 px-3.5 py-4 text-center text-xs text-[var(--tc-muted)]">
            No messages yet.
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-[var(--tc-border)] p-3">
        {canWrite ? (
          <form onSubmit={onSend} className="flex items-center gap-2">
            <input
              name="body"
              required
              maxLength={2000}
              aria-label="Chat message"
              placeholder="Write a session message"
              className="h-9 min-w-0 flex-1 rounded-full bg-[var(--tc-subtle)] px-3.5 text-sm focus:bg-[var(--tc-surface)]"
            />
            <Button type="submit" size="sm" className="h-9 px-4">
              Send
            </Button>
          </form>
        ) : (
          <p className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-muted)]">
            Session chat is read-only (24h post-session lock active or observer
            mode).
          </p>
        )}
      </div>
    </section>
  );
}

export function SessionAssetsPanel({
  assets,
  canUpload,
  onUpload,
  onDownload,
}: {
  assets: ClassroomAsset[];
  canUpload: boolean;
  onUpload: (event: FormEvent<HTMLFormElement>) => void;
  onDownload: (assetId: string) => void;
}) {
  return (
    <section
      aria-label="Session assets"
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
    >
      {canUpload && (
        <form
          onSubmit={onUpload}
          className="space-y-2.5 rounded-2xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-subtle)]/50 p-3"
        >
          <p className="text-xs font-medium text-[var(--tc-ink)]">
            Share PDF, PNG, or JPEG reference
          </p>
          <input
            type="file"
            name="file"
            accept="application/pdf,image/png,image/jpeg"
            required
            className="block w-full cursor-pointer text-xs text-[var(--tc-muted)] file:mr-2.5 file:cursor-pointer file:rounded-full file:border-0 file:bg-[var(--accent)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
          />
          <Button type="submit" size="sm" variant="outline" className="w-full">
            Upload asset
          </Button>
        </form>
      )}

      {assets.length > 0 ? (
        <ul className="space-y-2">
          {assets.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--tc-ink)]">
                  {a.originalName}
                </p>
                <p className="tc-meta-mono truncate text-[11px] text-[var(--tc-muted)]">
                  {a.mimeType} · {a.sizeBytes} bytes
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onDownload(a.id)}
                className="h-8 shrink-0 px-2.5 text-xs"
              >
                <DownloadSimpleIcon className="h-3.5 w-3.5" weight="regular" />
                <span>Download</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--tc-muted)]">
          No shared session files yet.
        </p>
      )}
    </section>
  );
}

export function CompletedSessionForms({
  logs,
  reviews,
  readOnly = false,
  onSaveLog,
  onSubmitReview,
}: {
  logs: ClassroomLog[];
  reviews: ClassroomReview[];
  readOnly?: boolean;
  onSaveLog: (event: FormEvent<HTMLFormElement>) => void;
  onSubmitReview: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="space-y-4 border-t border-[var(--tc-border)] pt-4">
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[var(--tc-ink)]">
          Session log
        </h3>
        {!readOnly && (
          <form onSubmit={onSaveLog} className="grid gap-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
                Topics covered
                <textarea
                  name="topicsCovered"
                  required
                  maxLength={2000}
                  rows={2}
                  className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-ink)]"
                />
              </label>
              <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
                Accomplishments
                <textarea
                  name="accomplishments"
                  maxLength={2000}
                  rows={2}
                  className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-ink)]"
                />
              </label>
              <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
                Homework
                <textarea
                  name="homework"
                  maxLength={2000}
                  rows={2}
                  className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-ink)]"
                />
              </label>
              <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
                Next steps
                <textarea
                  name="nextSteps"
                  maxLength={2000}
                  rows={2}
                  className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-ink)]"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                Save session log
              </Button>
            </div>
          </form>
        )}
        {readOnly && logs.length === 0 && (
          <p className="text-xs text-[var(--tc-muted)]">
            No session logs recorded.
          </p>
        )}
        {logs.map((l) => (
          <article
            key={l.authorId}
            className="space-y-1 rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs text-[var(--tc-ink)]"
          >
            <p className="font-semibold">{l.topicsCovered}</p>
            {l.accomplishments && (
              <p className="text-[var(--tc-muted)]">{l.accomplishments}</p>
            )}
            {l.homework && (
              <p className="text-[var(--tc-muted)]">Homework: {l.homework}</p>
            )}
            {l.nextSteps && (
              <p className="text-[var(--tc-muted)]">Next: {l.nextSteps}</p>
            )}
          </article>
        ))}
      </div>

      <div className="space-y-2.5 border-t border-[var(--tc-border)] pt-3">
        <h3 className="text-xs font-semibold text-[var(--tc-ink)]">
          Session review
        </h3>
        {!readOnly && reviews.length === 0 ? (
          <form onSubmit={onSubmitReview} className="grid gap-2.5">
            <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
              Rating (1–5)
              <div className="relative">
                <select
                  name="rating"
                  defaultValue="5"
                  className="h-9 w-full appearance-none rounded-xl bg-[var(--tc-subtle)] pl-3 pr-8 text-xs text-[var(--tc-ink)]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <CaretDownIcon
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--tc-faint)]"
                  weight="bold"
                />
              </div>
            </label>
            <fieldset className="space-y-1.5">
              <legend className="text-[11px] font-semibold text-[var(--tc-muted)]">
                Tags
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {reviewTagOptions.map((tag) => (
                  <label
                    key={tag.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tc-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--tc-ink)]"
                  >
                    <input
                      type="checkbox"
                      name="tags"
                      value={tag.id}
                      className="accent-[var(--accent)]"
                    />
                    <span>{tag.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="grid gap-1 text-[11px] font-semibold text-[var(--tc-muted)]">
              Comment
              <textarea
                name="comment"
                maxLength={2000}
                rows={2}
                className="rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-ink)]"
              />
            </label>
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                Submit review
              </Button>
            </div>
          </form>
        ) : reviews.length > 0 ? (
          reviews.map((r) => (
            <article
              key={r.id}
              className="space-y-1 rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs text-[var(--tc-ink)]"
            >
              <p className="font-semibold">Rating: {r.rating}/5</p>
              {r.tags.length > 0 && (
                <p className="text-[var(--tc-muted)]">
                  Tags: {r.tags.join(', ')}
                </p>
              )}
              {r.comment && (
                <p className="text-[var(--tc-muted)]">{r.comment}</p>
              )}
            </article>
          ))
        ) : (
          <p className="text-xs text-[var(--tc-muted)]">
            No session reviews submitted.
          </p>
        )}
      </div>
    </div>
  );
}
