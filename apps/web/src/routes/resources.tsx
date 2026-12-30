import {
  BookOpenIcon,
  CaretDownIcon,
  DownloadSimpleIcon,
  FileCodeIcon,
  FileImageIcon,
  FilePdfIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PushPinIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  AnnouncementItem,
  IdentityMe,
  PendingResource,
  ResourceItem,
  Subject,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppHeader } from '../components/app-header';
import { Button } from '../components/ui/button';
import { TactileIcon } from '../components/ui/tactile-icon';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/resources')({
  component: ResourcesPage,
});

function pickResourceIcon(resource: ResourceItem) {
  const mime = resource.mimeType.toLowerCase();
  const name = `${resource.originalFilename} ${resource.title}`.toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) return FilePdfIcon;
  if (mime.startsWith('image/')) return FileImageIcon;
  if (
    name.includes('repo') ||
    name.includes('code') ||
    name.includes('sql') ||
    name.includes('c ') ||
    name.includes('typescript')
  ) {
    return FileCodeIcon;
  }
  return BookOpenIcon;
}

function ResourcesPage() {
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [pending, setPending] = useState<PendingResource[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');

  const loadKey = userId ? `${userId}:${subjectId}:${query}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setResources([]);
      setPending([]);
      setAnnouncements([]);
      return;
    }
    let active = true;
    async function load() {
      try {
        const [person, subjectList, resourceList, activeAnnouncements] =
          await Promise.all([
            api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
            api.api.marketplace.subjects.$get().then((r) => read<Subject[]>(r)),
            api.api.community.resources
              .$get({
                query: {
                  ...(subjectId ? { subjectId } : {}),
                  ...(query ? { q: query } : {}),
                },
              })
              .then((r) => read<ResourceItem[]>(r)),
            api.api.community.announcements
              .$get()
              .then((r) => read<AnnouncementItem[]>(r)),
          ]);
        const queue = person.roles.includes('admin')
          ? await read<PendingResource[]>(
              await api.api.community.admin.resources.$get(),
            )
          : [];
        if (!active) return;
        setMe(person);
        setSubjects(subjectList);
        setResources(resourceList);
        setAnnouncements(activeAnnouncements);
        setPending(queue);
      } catch {
        if (active) setNotice('Could not load resources and announcements.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadKey, subjectId, query]);

  async function run(fn: () => Promise<void>, okMessage = 'Updated.') {
    try {
      await fn();
      setNotice(okMessage);
      setRevision((n) => n + 1);
    } catch {
      setNotice('Request could not be completed.');
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) return;
    await run(async () => {
      await read(
        await api.api.community.resources.$post({
          form: {
            subjectId: String(data.get('subjectId') ?? ''),
            title: String(data.get('title') ?? ''),
            description: String(data.get('description') ?? ''),
            file,
          },
        }),
      );
      form.reset();
    }, 'Resource submitted for admin approval.');
  }

  async function download(id: string) {
    try {
      const res = await read<{ url: string; downloadCount: number }>(
        await api.api.community.resources[':id'].download.$post({
          param: { id },
        }),
      );
      setResources((items) =>
        items.map((item) =>
          item.id === id ? { ...item, downloadCount: res.downloadCount } : item,
        ),
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch {
      setNotice('Resource download unavailable.');
    }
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
    }, 'Announcement published.');
  }

  return (
    <div className="min-h-screen">
      <AppHeader isTutor={me?.roles.includes('tutor')} />

      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-24 pt-5 sm:px-6 md:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
              Resource Hub
            </h1>
            <p className="mt-1 text-sm text-[var(--tc-muted)]">
              Approved study guides, lab reviewers, and campus announcements.
            </p>
          </div>
          {userId && (
            <a
              href="#submit-resource"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--tc-surface)] px-4 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
            >
              <UploadSimpleIcon className="h-4 w-4" weight="regular" />
              <span>Share resource</span>
            </a>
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
              to view approved study resources and campus announcements.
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
                          {me?.roles.includes('admin') && (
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

            <section aria-label="Resource library" className="space-y-4">
              <div className="flex flex-col gap-3">
                <form
                  className="flex flex-wrap items-center gap-2 rounded-3xl bg-[var(--tc-surface)] p-2 shadow-[var(--tc-shadow)] sm:rounded-full sm:pl-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setQuery(q);
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <MagnifyingGlassIcon
                      className="h-4 w-4 shrink-0 text-[var(--tc-faint)]"
                      weight="regular"
                    />
                    <input
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      maxLength={100}
                      aria-label="Search resources"
                      placeholder="Search reviewers, labs, cheatsheets..."
                      className="h-9 min-w-0 flex-1 !bg-transparent px-1 text-sm focus-visible:!shadow-none"
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Filter
                  </Button>
                </form>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setSubjectId('')}
                    className={
                      subjectId === ''
                        ? 'shrink-0 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                        : 'shrink-0 rounded-full bg-[var(--tc-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)]'
                    }
                  >
                    All tracks
                  </button>
                  {subjects.map((s) => {
                    const active = subjectId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSubjectId(active ? '' : s.id)}
                        className={
                          active
                            ? 'shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white'
                            : 'shrink-0 rounded-full bg-[var(--tc-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)]'
                        }
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {resources.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {resources.map((r) => (
                    <article
                      key={r.id}
                      className="flex h-full flex-col rounded-3xl border border-transparent bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent)]/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <TactileIcon
                          icon={pickResourceIcon(r)}
                          accent="neutral"
                          size="md"
                          className="text-[var(--accent-ink)]"
                        />
                        <span className="truncate rounded-full bg-[var(--tc-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--tc-muted)]">
                          {r.subjectName}
                        </span>
                      </div>

                      <div className="mt-4 space-y-1.5">
                        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-[var(--tc-ink)]">
                          {r.title}
                        </h3>
                        <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-5 text-[var(--tc-muted)]">
                          {r.description || r.originalFilename}
                        </p>
                      </div>

                      <p className="mt-3 truncate text-xs text-[var(--tc-faint)]">
                        by {r.uploaderDisplayName} · {r.originalFilename}
                      </p>

                      <div className="mt-auto pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => void download(r.id)}
                        >
                          <DownloadSimpleIcon
                            className="h-3.5 w-3.5"
                            weight="regular"
                          />
                          <span>Download ({r.downloadCount})</span>
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/75 p-8 text-center">
                  <p className="text-sm font-semibold text-[var(--tc-ink)]">
                    No approved resources match your filter.
                  </p>
                  <p className="mt-1 text-xs text-[var(--tc-muted)]">
                    Try clearing your search or selecting All tracks.
                  </p>
                </div>
              )}
            </section>

            <section
              id="submit-resource"
              className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]"
            >
              <div>
                <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                  Submit a resource
                </h2>
                <p className="mt-1 text-xs text-[var(--tc-muted)]">
                  PDF, JPEG, or PNG up to 5 MiB. Uploads are reviewed before
                  appearing in the library.
                </p>
              </div>
              <form onSubmit={upload} className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                    Resource subject
                    <div className="relative">
                      <select
                        name="subjectId"
                        required
                        className="h-10 w-full appearance-none rounded-xl pl-3.5 pr-9 text-sm"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <CaretDownIcon
                        className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tc-faint)]"
                        weight="bold"
                      />
                    </div>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                    Resource title
                    <input
                      name="title"
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder="e.g. C Pointers Quick Reference"
                      className="h-10 rounded-xl px-3.5 text-sm"
                    />
                  </label>
                </div>
                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Description
                  <textarea
                    name="description"
                    rows={2}
                    maxLength={2000}
                    placeholder="Topics covered and recommended course level..."
                    className="rounded-2xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  File (PDF, PNG, JPEG)
                  <input
                    type="file"
                    name="file"
                    accept="application/pdf,image/png,image/jpeg"
                    required
                  />
                </label>
                <div className="flex justify-end">
                  <Button type="submit">Upload for review</Button>
                </div>
              </form>
            </section>

            {me?.roles.includes('admin') && (
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                  <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                    Publish announcement
                  </h2>
                  <form onSubmit={postAnnouncement} className="grid gap-3">
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Announcement title
                      <input
                        name="title"
                        required
                        minLength={2}
                        maxLength={160}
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
                        className="rounded-2xl px-3.5 py-2.5 text-sm"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
                      <input type="checkbox" name="isPinned" /> Pin to top
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Expires at (Asia/Manila, optional)
                      <input
                        type="datetime-local"
                        name="expiresAt"
                        className="h-10 rounded-xl px-3.5 text-sm"
                      />
                    </label>
                    <Button type="submit">Publish announcement</Button>
                  </form>
                </section>

                <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                  <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                    Pending resource approvals
                  </h2>
                  {pending.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] p-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[var(--tc-ink)]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--tc-muted)]">
                          {item.subjectName} · {item.originalFilename} ·{' '}
                          {item.moderationStatus}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void run(async () => {
                              await read(
                                await api.api.community.admin.resources[
                                  ':id'
                                ].review.$post({
                                  param: { id: item.id },
                                  json: { decision: 'approved' },
                                }),
                              );
                            }, 'Resource approved.')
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
                                await api.api.community.admin.resources[
                                  ':id'
                                ].review.$post({
                                  param: { id: item.id },
                                  json: { decision: 'rejected' },
                                }),
                              );
                            }, 'Resource rejected.')
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    </article>
                  ))}
                  {pending.length === 0 && (
                    <p className="text-xs text-[var(--tc-muted)]">
                      No resources awaiting review.
                    </p>
                  )}
                </section>
              </div>
            )}
          </>
        )}

        {notice && (
          <p
            role="status"
            className="text-xs font-medium text-[var(--tc-muted)]"
          >
            {notice}
          </p>
        )}
      </main>
    </div>
  );
}
