import {
  ChatCircleDotsIcon,
  CheckCircleIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PlusIcon,
  PushPinIcon,
  ThumbsUpIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  AnnouncementItem,
  FlaggedCommonsItem,
  IdentityMe,
  StudyPostItem,
  StudyPostThread,
  Subject,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { Modal } from '../components/ui/modal';
import { SelectMenu } from '../components/ui/select-menu';
import { TrackFilterStrip } from '../components/ui/track-strip';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/commons')({ component: CommonsPage });

const postTypeLabels: Record<StudyPostItem['postType'], string> = {
  question: 'Question',
  study_note: 'Study note',
  resource_drop: 'Resource drop',
  reviewer_pack: 'Reviewer pack',
};

function CommonsPage() {
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [postType, setPostType] = useState<'' | StudyPostItem['postType']>('');
  const [sortBy, setSortBy] = useState<'recent' | 'helpful'>('recent');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [posts, setPosts] = useState<StudyPostItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<StudyPostThread | null>(null);
  const [flagged, setFlagged] = useState<FlaggedCommonsItem[]>([]);
  const [invitePrompt, setInvitePrompt] = useState<{
    responderDisplayName: string;
    responderId: string;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');

  const listKey = userId
    ? `${userId}:${subjectId}:${postType}:${query}:${revision}`
    : null;

  useEffect(() => {
    if (!listKey) {
      setMe(null);
      setPosts([]);
      setAnnouncements([]);
      setThread(null);
      setFlagged([]);
      return;
    }
    let active = true;
    async function load() {
      try {
        const [person, subjectList, postList, activeAnnouncements] =
          await Promise.all([
            api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
            api.api.marketplace.subjects.$get().then((r) => read<Subject[]>(r)),
            api.api.community.commons.posts
              .$get({
                query: {
                  ...(subjectId ? { subjectId } : {}),
                  ...(postType ? { postType } : {}),
                  ...(query ? { q: query } : {}),
                },
              })
              .then((r) => read<StudyPostItem[]>(r)),
            api.api.community.announcements
              .$get()
              .then((r) => read<AnnouncementItem[]>(r))
              .catch((): AnnouncementItem[] => []),
          ]);
        const queue = person.roles.includes('admin')
          ? await read<FlaggedCommonsItem[]>(
              await api.api.community.admin.commons.flagged.$get(),
            )
          : [];
        if (!active) return;
        setMe(person);
        setSubjects(subjectList);
        setPosts(postList);
        setAnnouncements(
          Array.isArray(activeAnnouncements) ? activeAnnouncements : [],
        );
        setFlagged(queue);
      } catch {
        if (active) setNotice('Could not load Subject Commons.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [listKey, subjectId, postType, query]);

  const threadKey =
    userId && selectedId ? `${userId}:${selectedId}:${revision}` : null;

  useEffect(() => {
    if (!threadKey || !selectedId) {
      setThread(null);
      return;
    }
    let active = true;
    api.api.community.commons.posts[':id']
      .$get({ param: { id: selectedId } })
      .then((r) => read<StudyPostThread>(r))
      .then((data) => {
        if (active) setThread(data);
      })
      .catch(() => {
        if (active) {
          setThread(null);
          setNotice('Thread unavailable.');
        }
      });
    return () => {
      active = false;
    };
  }, [threadKey, selectedId]);

  async function run(fn: () => Promise<void>, okMessage = 'Updated.') {
    try {
      await fn();
      setNotice(okMessage);
      setRevision((n) => n + 1);
    } catch {
      setNotice('Request could not be completed.');
    }
  }

  async function createPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get('honor') !== 'on') {
      setNotice('Confirm the honor code before posting.');
      return;
    }
    await run(async () => {
      const created = await read<{
        id: string;
        moderationStatus: string;
        offPlatformWarnings: string[];
      }>(
        await api.api.community.commons.posts.$post({
          json: {
            subjectId: String(data.get('subjectId') ?? ''),
            postType: String(data.get('postType') ?? 'question') as
              | 'question'
              | 'study_note'
              | 'resource_drop'
              | 'reviewer_pack',
            title: String(data.get('title') ?? ''),
            body: String(data.get('body') ?? ''),
            honorConfirmed: true,
          },
        }),
      );
      form.reset();
      setPostModalOpen(false);
      setSelectedId(created.id);
      if (created.moderationStatus === 'flagged') {
        setNotice(
          'Post held for admin moderation review. No automatic penalty was applied.',
        );
      } else if (created.offPlatformWarnings.length) {
        setNotice(
          `Post published with off-platform link warning (${created.offPlatformWarnings.join(', ')}).`,
        );
      }
    }, 'Post published.');
  }

  async function postAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const expiresRaw = String(data.get('expiresAt') ?? '').trim();
    const expiresAt = expiresRaw
      ? new Date(`${expiresRaw}+08:00`).toISOString()
      : null;
    await run(async () => {
      await read(
        await api.api.community.admin.announcements.$post({
          json: {
            title: String(data.get('title') ?? ''),
            content: String(data.get('content') ?? ''),
            isPinned: data.get('isPinned') === 'on',
            expiresAt,
          },
        }),
      );
      form.reset();
      setAnnouncementOpen(false);
    }, 'Announcement published.');
  }

  async function addReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    const form = event.currentTarget;
    const body = String(new FormData(form).get('body') ?? '').trim();
    if (!body) return;
    await run(async () => {
      const created = await read<{ moderationStatus: string }>(
        await api.api.community.commons.posts[':id'].replies.$post({
          param: { id: selectedId },
          json: { body },
        }),
      );
      form.reset();
      if (created.moderationStatus === 'flagged') {
        setNotice('Reply held for admin moderation review.');
      }
    }, 'Reply posted.');
  }

  async function acceptReply(postId: string, replyId: string) {
    await run(async () => {
      const result = await read<{
        acceptedReplyId: string | null;
        responderId: string;
        responderDisplayName: string;
        showTutorInvitePrompt: boolean;
      }>(
        await api.api.community.commons.posts[':id'].accept[':replyId'].$post({
          param: { id: postId, replyId },
        }),
      );
      if (result.showTutorInvitePrompt) {
        setInvitePrompt({
          responderId: result.responderId,
          responderDisplayName: result.responderDisplayName,
        });
      } else {
        setInvitePrompt(null);
      }
    }, 'Accepted answer saved.');
  }

  const sortedPosts = [...posts].sort((a, b) => {
    if (sortBy === 'helpful') {
      if (b.helpfulCount !== a.helpfulCount) {
        return b.helpfulCount - a.helpfulCount;
      }
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const isAdmin = Boolean(me?.roles.includes('admin'));

  return (
    <AppShell isTutor={me?.roles.includes('tutor')}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Async Subject Commons
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Campus announcements, coursework Q&amp;A, study notes, and peer
            explanations across CIT tracks.
          </p>
        </div>
        {userId && (
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAnnouncementOpen(true)}
              >
                <MegaphoneIcon className="h-4 w-4" weight="regular" />
                <span>Publish announcement</span>
              </Button>
            )}
            <Button type="button" onClick={() => setPostModalOpen(true)}>
              <PlusIcon className="h-4 w-4" weight="bold" />
              <span>New post</span>
            </Button>
          </div>
        )}
      </div>

      {!userId && (
        <div className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
          <p className="text-sm text-[var(--tc-muted)]">
            <Link
              to="/identity"
              className="font-semibold text-[var(--accent-ink)] underline"
            >
              Sign in
            </Link>{' '}
            to participate in Subject Commons.
          </p>
        </div>
      )}

      {userId && (
        <>
          {announcements.length > 0 && (
            <section aria-label="Announcements" className="space-y-3">
              <div className="flex items-center gap-2">
                <MegaphoneIcon
                  className="h-4 w-4 text-[var(--accent-ink)]"
                  weight="regular"
                />
                <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                  Campus Announcements
                </h2>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {announcements.map((a) => (
                  <article
                    key={a.id}
                    className="flex flex-col justify-between gap-2 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--tc-ink)]">
                          {a.isPinned && (
                            <PushPinIcon
                              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]"
                              weight="fill"
                            />
                          )}
                          <span>
                            {a.isPinned ? '[Pinned] ' : ''}
                            {a.title}
                          </span>
                        </h3>
                        {isAdmin && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void run(async () => {
                                await read(
                                  await api.api.community.admin.announcements[
                                    ':id'
                                  ].$delete({ param: { id: a.id } }),
                                );
                              }, 'Announcement removed.')
                            }
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
                        {a.content}
                      </p>
                    </div>
                    <p className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                      Published {formatManila(a.publishedAt)}
                      {a.expiresAt
                        ? ` · Expires ${formatManila(a.expiresAt)} Asia/Manila`
                        : ''}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section aria-label="Filter discussions" className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <form
                className="flex flex-1 flex-col gap-2 rounded-3xl bg-[var(--tc-surface)] p-2 shadow-[var(--tc-shadow)] sm:flex-row sm:items-center sm:rounded-full sm:pl-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  setQuery(q);
                }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 px-1 sm:px-0">
                  <MagnifyingGlassIcon
                    className="h-4 w-4 shrink-0 text-[var(--tc-faint)]"
                    weight="regular"
                  />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    maxLength={100}
                    aria-label="Search"
                    placeholder="Search questions, study notes, topics..."
                    className="h-9 min-w-0 flex-1 !bg-transparent px-1 text-sm focus-visible:!shadow-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <SelectMenu
                    ariaLabel="Filter type"
                    srOnlyLabel
                    value={postType}
                    onValueChange={(next) =>
                      setPostType(next as '' | StudyPostItem['postType'])
                    }
                    options={[
                      { value: '', label: 'All types' },
                      { value: 'question', label: 'Question' },
                      { value: 'study_note', label: 'Study note' },
                      { value: 'resource_drop', label: 'Resource drop' },
                      { value: 'reviewer_pack', label: 'Reviewer pack' },
                    ]}
                    className="min-w-0 flex-1 sm:w-40 sm:flex-none"
                    triggerClassName="h-9 rounded-full text-xs font-medium"
                  />
                  <Button type="submit" size="sm" className="shrink-0">
                    Search
                  </Button>
                </div>
              </form>

              <div className="inline-flex w-fit items-center gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)]">
                <button
                  type="button"
                  onClick={() => setSortBy('recent')}
                  className={
                    sortBy === 'recent'
                      ? 'rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                      : 'rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]'
                  }
                >
                  Recent
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('helpful')}
                  className={
                    sortBy === 'helpful'
                      ? 'rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                      : 'rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]'
                  }
                >
                  Most helpful
                </button>
              </div>
            </div>

            <TrackFilterStrip
              subjects={subjects}
              selectedId={subjectId}
              onSelect={setSubjectId}
            />
          </section>

          <div
            className={
              isAdmin && flagged.length > 0
                ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start'
                : 'space-y-5'
            }
          >
            <div className="min-w-0 space-y-5">
              {thread && (
                <section
                  className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] ring-2 ring-[var(--accent)]/25"
                  aria-label="Post thread"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-[var(--tc-subtle)] px-2.5 py-0.5 font-medium text-[var(--tc-ink)]">
                          {thread.post.subjectName}
                        </span>
                        <span className="text-[var(--tc-muted)]">
                          {postTypeLabels[thread.post.postType]}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold tracking-tight text-[var(--tc-ink)]">
                        {thread.post.title}
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        by {thread.post.authorDisplayName} ·{' '}
                        <span className="tc-meta-mono">
                          {formatManila(thread.post.createdAt)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close thread"
                      onClick={() => setSelectedId(null)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]"
                    >
                      <XIcon className="h-4 w-4" weight="regular" />
                    </button>
                  </div>

                  <div className="whitespace-pre-wrap rounded-2xl bg-[var(--tc-subtle)] p-4 text-sm leading-relaxed text-[var(--tc-ink)]">
                    {thread.post.body}
                  </div>

                  {thread.post.offPlatformWarnings.length > 0 && (
                    <p
                      role="alert"
                      className="flex items-start gap-2 rounded-2xl border border-[#D97706]/35 bg-[#FEF7E6] p-3 text-xs text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2212] dark:text-[#FDE68A]"
                    >
                      <WarningCircleIcon
                        className="mt-0.5 h-4 w-4 shrink-0"
                        weight="fill"
                      />
                      <span>
                        Off-platform link warning:{' '}
                        {thread.post.offPlatformWarnings.join(', ')}
                      </span>
                    </p>
                  )}

                  {invitePrompt && (
                    <div
                      role="status"
                      className="space-y-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4"
                    >
                      <p className="text-sm text-[var(--tc-ink)]">
                        Answer accepted! {invitePrompt.responderDisplayName} is
                        a verified tutor accepting bookings. Would you like to
                        book a 1-on-1 session?
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          to="/tutors"
                          className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                        >
                          Book a 1-on-1 session
                        </Link>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setInvitePrompt(null)}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 pt-1">
                    <h3 className="text-sm font-semibold text-[var(--tc-ink)]">
                      Replies ({thread.replies.length})
                    </h3>
                    {thread.replies.map((r) => {
                      const isAccepted = thread.post.acceptedReplyId === r.id;
                      const canAccept =
                        thread.post.authorId === userId &&
                        r.authorId !== userId &&
                        r.moderationStatus === 'approved' &&
                        thread.post.moderationStatus === 'approved';
                      return (
                        <article
                          key={r.id}
                          className={
                            isAccepted
                              ? 'space-y-2.5 rounded-2xl border border-[#16A34A]/35 bg-[var(--tc-subtle)] p-4'
                              : 'space-y-2.5 rounded-2xl bg-[var(--tc-subtle)] p-4'
                          }
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <p className="font-semibold text-[var(--tc-ink)]">
                              {r.authorDisplayName}{' '}
                              <span className="font-normal text-[var(--tc-faint)]">
                                · {formatManila(r.createdAt)}
                              </span>
                            </p>
                            {isAccepted && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                                Accepted Answer
                              </span>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--tc-ink)]">
                            {r.body}
                          </p>
                          {r.offPlatformWarnings.length > 0 && (
                            <p
                              role="alert"
                              className="rounded-xl border border-[#D97706]/35 bg-[#FEF7E6] p-2.5 text-xs text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2212] dark:text-[#FDE68A]"
                            >
                              Off-platform link warning:{' '}
                              {r.offPlatformWarnings.join(', ')}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {r.moderationStatus === 'approved' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void run(async () => {
                                    await read(
                                      await api.api.community.commons.replies[
                                        ':id'
                                      ].vote.$put({
                                        param: { id: r.id },
                                        json: { helpful: !r.viewerVoted },
                                      }),
                                    );
                                  })
                                }
                              >
                                <ThumbsUpIcon
                                  className="h-3.5 w-3.5"
                                  weight={r.viewerVoted ? 'fill' : 'regular'}
                                />
                                <span>
                                  {r.viewerVoted ? 'Unmark helpful' : 'Helpful'}{' '}
                                  ({r.helpfulCount})
                                </span>
                              </Button>
                            )}
                            {canAccept && !isAccepted && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  void acceptReply(thread.post.id, r.id)
                                }
                              >
                                <CheckCircleIcon
                                  className="h-3.5 w-3.5"
                                  weight="regular"
                                />
                                <span>Accept answer</span>
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                    {thread.replies.length === 0 && (
                      <p className="text-xs text-[var(--tc-muted)]">
                        No replies yet. Share an explanation below.
                      </p>
                    )}
                  </div>

                  {thread.post.moderationStatus === 'approved' && (
                    <form onSubmit={addReply} className="grid gap-3 pt-2">
                      <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                        Your reply
                        <textarea
                          name="body"
                          required
                          minLength={2}
                          maxLength={4000}
                          rows={3}
                          placeholder="Write a clear, helpful explanation..."
                          className="rounded-2xl px-3.5 py-2.5 text-sm"
                        />
                      </label>
                      <div className="flex justify-end">
                        <Button type="submit">Post</Button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              <section aria-label="Browse discussions" className="space-y-3">
                {sortedPosts.map((p) => {
                  const isSelected = selectedId === p.id;
                  return (
                    <article
                      key={p.id}
                      className={
                        isSelected
                          ? 'rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] ring-2 ring-[var(--accent)]/40'
                          : 'rounded-3xl border border-transparent bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] transition-all duration-150 hover:border-[var(--accent)]/30'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[var(--tc-subtle)] px-2.5 py-1 font-medium text-[var(--tc-ink)]">
                            {p.subjectName}
                          </span>
                          <span className="text-[var(--tc-muted)]">
                            {postTypeLabels[p.postType]}
                          </span>
                          {p.acceptedReplyId && (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D] dark:text-[#4ADE80]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                              Solved
                            </span>
                          )}
                          {p.moderationStatus === 'flagged' && (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309] dark:text-[#FBBF24]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                              Under review
                            </span>
                          )}
                        </div>
                        <span className="tc-meta-mono shrink-0 text-[var(--tc-faint)]">
                          {p.helpfulCount} helpful
                        </span>
                      </div>

                      <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-[var(--tc-ink)]">
                        {p.title}
                      </h3>

                      <p className="mt-1.5 text-xs text-[var(--tc-muted)]">
                        by {p.authorDisplayName} ·{' '}
                        <span className="tc-meta-mono">
                          {formatManila(p.createdAt)}
                        </span>
                      </p>

                      {p.offPlatformWarnings.length > 0 && (
                        <p
                          role="alert"
                          className="mt-3 rounded-2xl border border-[#D97706]/35 bg-[#FEF7E6] p-3 text-xs text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2212] dark:text-[#FDE68A]"
                        >
                          Off-platform link warning: unallowlisted domain(s){' '}
                          {p.offPlatformWarnings.join(', ')}. Keep tutoring and
                          personal contact inside TechConnect.
                        </p>
                      )}

                      {p.moderationStatus === 'flagged' && (
                        <p className="mt-2 text-xs text-[var(--tc-muted)]">
                          Held for admin moderation review. Visible only to you
                          and moderators.
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={isSelected ? 'default' : 'outline'}
                          onClick={() => setSelectedId(p.id)}
                        >
                          <ChatCircleDotsIcon
                            className="h-3.5 w-3.5"
                            weight="regular"
                          />
                          <span>Open thread</span>
                        </Button>
                        {p.moderationStatus === 'approved' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void run(
                                async () => {
                                  await read(
                                    await api.api.community.commons.posts[
                                      ':id'
                                    ].vote.$put({
                                      param: { id: p.id },
                                      json: { helpful: !p.viewerVoted },
                                    }),
                                  );
                                },
                                p.viewerVoted
                                  ? 'Helpful vote removed.'
                                  : 'Marked helpful.',
                              )
                            }
                          >
                            <ThumbsUpIcon
                              className="h-3.5 w-3.5"
                              weight={p.viewerVoted ? 'fill' : 'regular'}
                            />
                            <span>
                              {p.viewerVoted ? 'Unmark helpful' : 'Helpful'} (
                              {p.helpfulCount})
                            </span>
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}

                {sortedPosts.length === 0 && (
                  <div className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/75 p-8 text-center">
                    <p className="text-sm font-semibold text-[var(--tc-ink)]">
                      No study posts found.
                    </p>
                    <p className="mt-1 text-xs text-[var(--tc-muted)]">
                      Ask the first coursework question using New post.
                    </p>
                  </div>
                )}
              </section>
            </div>

            {isAdmin && flagged.length > 0 && (
              <aside className="space-y-4">
                <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-base font-semibold text-[var(--tc-ink)]">
                    Flagged commons moderation queue
                  </h2>
                  {flagged.map((item) => (
                    <article
                      key={item.id}
                      className="space-y-2 rounded-2xl bg-[var(--tc-subtle)] p-4"
                    >
                      <p className="text-xs font-semibold text-[var(--tc-muted)]">
                        {item.targetType} · {item.authorDisplayName}
                      </p>
                      {item.title && (
                        <p className="text-sm font-semibold text-[var(--tc-ink)]">
                          {item.title}
                        </p>
                      )}
                      <p className="text-xs text-[var(--tc-muted)]">
                        {item.body}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void run(async () => {
                              await read(
                                await api.api.community.admin.commons[
                                  ':id'
                                ].review.$post({
                                  param: { id: item.id },
                                  json: {
                                    targetType: item.targetType,
                                    decision: 'approved',
                                  },
                                }),
                              );
                            }, 'Item approved.')
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void run(async () => {
                              await read(
                                await api.api.community.admin.commons[
                                  ':id'
                                ].review.$post({
                                  param: { id: item.id },
                                  json: {
                                    targetType: item.targetType,
                                    decision: 'hidden',
                                  },
                                }),
                              );
                            }, 'Item hidden.')
                          }
                        >
                          Hide
                        </Button>
                      </div>
                    </article>
                  ))}
                </section>
              </aside>
            )}
          </div>
        </>
      )}

      <Modal
        open={Boolean(userId && postModalOpen)}
        onClose={() => setPostModalOpen(false)}
        title="Create study post"
        subtitle="Share a question, study note, or reviewer with peers."
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
              <input
                type="checkbox"
                name="honor"
                form="create-post-form"
                required
                className="accent-[var(--accent)]"
              />
              <span>I confirm this follows the CIT Academic Honor Code.</span>
            </label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPostModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" form="create-post-form">
                Publish post
              </Button>
            </div>
          </div>
        }
      >
        <form
          id="create-post-form"
          onSubmit={createPost}
          className="grid gap-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectMenu
              label="Subject"
              name="subjectId"
              required
              defaultValue={subjects[0]?.id ?? ''}
              options={subjects.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
            />
            <SelectMenu
              label="Post type"
              name="postType"
              defaultValue="question"
              options={[
                { value: 'question', label: 'Question' },
                { value: 'study_note', label: 'Study note' },
                { value: 'resource_drop', label: 'Resource drop' },
                { value: 'reviewer_pack', label: 'Reviewer pack' },
              ]}
            />
          </div>
          <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
            Post title
            <input
              name="title"
              required
              minLength={3}
              maxLength={160}
              placeholder="Summarize your question or topic..."
              className="h-9 rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
            Post details
            <textarea
              name="body"
              required
              minLength={3}
              maxLength={6000}
              rows={4}
              placeholder="Explain what you tried or share notes..."
              className="rounded-2xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </form>
      </Modal>

      <Modal
        open={Boolean(userId && isAdmin && announcementOpen)}
        onClose={() => setAnnouncementOpen(false)}
        title="Publish announcement"
        subtitle="Announcements appear at the top of Async Subject Commons until expiration."
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAnnouncementOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" form="publish-announcement-form">
              Publish announcement
            </Button>
          </div>
        }
      >
        <form
          id="publish-announcement-form"
          onSubmit={postAnnouncement}
          className="grid gap-3.5"
        >
          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            Announcement title
            <input
              name="title"
              required
              minLength={2}
              maxLength={160}
              placeholder="e.g. Midterm Review Week Schedule"
              className="h-10 rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            Announcement content
            <textarea
              name="content"
              required
              minLength={2}
              maxLength={4000}
              rows={3}
              placeholder="Share schedule updates or lab reminders..."
              className="rounded-2xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
            <input
              type="checkbox"
              name="isPinned"
              className="accent-[var(--accent)]"
            />
            <span>Pin to top</span>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            Expires at (Asia/Manila, optional)
            <input
              type="datetime-local"
              name="expiresAt"
              className="h-10 rounded-xl px-3.5 text-sm"
            />
          </label>
        </form>
      </Modal>

      {notice && (
        <p role="status" className="text-xs font-medium text-[var(--tc-muted)]">
          {notice}
        </p>
      )}
    </AppShell>
  );
}
