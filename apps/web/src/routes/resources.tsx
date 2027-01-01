import {
  BookOpenIcon,
  DownloadSimpleIcon,
  EyeIcon,
  FileCodeIcon,
  FileImageIcon,
  FilePdfIcon,
  MagnifyingGlassIcon,
  TrashIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  IdentityMe,
  PendingResource,
  ResourceItem,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Modal } from '../components/ui/modal';
import { SelectMenu } from '../components/ui/select-menu';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { TactileIcon } from '../components/ui/tactile-icon';
import { useToast } from '../components/ui/toast';
import { TrackFilterStrip } from '../components/ui/track-strip';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';
import { useSubjectsQuery } from '../lib/query-client';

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

function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function ResourcesPage() {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const subjectsQuery = useSubjectsQuery(userId);
  const subjects = subjectsQuery.data ?? [];
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [subjectId, setSubjectId] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [ownPending, setOwnPending] = useState<ResourceItem[]>([]);
  const [pending, setPending] = useState<PendingResource[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<ResourceItem | null>(null);
  const [revision, setRevision] = useState(0);

  const isAdmin = Boolean(me?.roles.includes('admin'));
  const loadKey = userId ? `${userId}:${subjectId}:${query}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setResources([]);
      setResourcesLoading(false);
      setOwnPending([]);
      setPending([]);
      return;
    }
    let active = true;
    setResourcesLoading(true);
    async function load() {
      try {
        const [person, resourceList] = await Promise.all([
          api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
          api.api.community.resources
            .$get({
              query: {
                ...(subjectId ? { subjectId } : {}),
                ...(query ? { q: query } : {}),
              },
            })
            .then((r) => read<ResourceItem[]>(r)),
        ]);
        const [queue, mine] = await Promise.all([
          person.roles.includes('admin')
            ? read<PendingResource[]>(
                await api.api.community.admin.resources.$get(),
              )
            : Promise.resolve([] as PendingResource[]),
          !person.roles.includes('admin')
            ? api.api.community.resources.mine
                .$get()
                .then((r) => read<ResourceItem[]>(r))
                .catch((): ResourceItem[] => [])
            : Promise.resolve([] as ResourceItem[]),
        ]);
        if (!active) return;
        setMe(person);
        setResources(resourceList);
        setOwnPending(mine);
        setPending(queue);
      } catch {
        if (active) toastRef.current.error('Could not load resources.');
      } finally {
        if (active) setResourcesLoading(false);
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
      toast.success(okMessage);
      setRevision((n) => n + 1);
    } catch {
      toast.error('Request could not be completed.');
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
      setShareOpen(false);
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
      setPreviewItem((cur) =>
        cur?.id === id ? { ...cur, downloadCount: res.downloadCount } : cur,
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.warning('Resource download unavailable.');
    }
  }

  const PreviewIcon = previewItem ? pickResourceIcon(previewItem) : FilePdfIcon;

  return (
    <AppShell roles={me?.roles}>
      <div className="w-full min-w-0 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
              Resource Hub
            </h1>
            <p className="mt-1 text-sm text-[var(--tc-muted)]">
              Approved CIT study guides, lab reviewers, and reference sheets.
            </p>
          </div>
          {userId && !isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setShareOpen(true)}
            >
              <UploadSimpleIcon className="h-4 w-4" weight="regular" />
              <span>Share resource</span>
            </Button>
          )}
        </div>

        {userId && (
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
                  className="h-9 min-w-0 flex-1 !border-transparent !bg-transparent px-1 text-sm focus-visible:!border-transparent focus-visible:!shadow-none"
                />
              </div>
              <Button type="submit" size="sm">
                Filter
              </Button>
            </form>

            <TrackFilterStrip
              subjects={subjects}
              selectedId={subjectId}
              onSelect={setSubjectId}
              loading={subjectsQuery.isPending}
            />
          </div>
        )}
      </div>

      {!userId && (
        <div className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
          <p className="text-sm text-[var(--tc-muted)]">
            <Link
              to="/login"
              className="font-semibold text-[var(--accent-ink)] underline"
            >
              Sign in
            </Link>{' '}
            to view approved study resources.
          </p>
        </div>
      )}

      {userId && (
        <>
          <section aria-label="Resource library" className="min-w-0 space-y-4">
            {resourcesLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <SkeletonCard
                    key={idx}
                    className="flex h-[248px] flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-[14px]" />
                      <Skeleton className="h-6 w-24" />
                    </div>
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-2/3" />
                    </div>
                    <Skeleton className="h-3 w-40" />
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-9 w-20" />
                      <Skeleton className="h-9 flex-1" />
                    </div>
                  </SkeletonCard>
                ))}
              </div>
            ) : resources.length > 0 ? (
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

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setPreviewItem(r)}
                      >
                        <EyeIcon className="h-3.5 w-3.5" weight="regular" />
                        <span>Preview</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => void download(r.id)}
                      >
                        <DownloadSimpleIcon
                          className="h-3.5 w-3.5"
                          weight="regular"
                        />
                        <span>Download ({r.downloadCount})</span>
                      </Button>
                      {isAdmin && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${r.title}`}
                          onClick={() =>
                            void run(async () => {
                              await read(
                                await api.api.community.resources[':id'].$delete(
                                  {
                                    param: { id: r.id },
                                  },
                                ),
                              );
                            }, 'Resource deleted.')
                          }
                        >
                          <TrashIcon className="h-3.5 w-3.5" weight="regular" />
                          <span>Delete</span>
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={BookOpenIcon}
                title="No approved resources match your filter"
                description={
                  isAdmin
                    ? 'Reset your track or search query to inspect approved resources.'
                    : 'Reset your track or search query, or share a study guide for admin review.'
                }
                action={
                  <>
                    {(subjectId || query) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSubjectId('');
                          setQ('');
                          setQuery('');
                        }}
                      >
                        Reset filters
                      </Button>
                    )}
                    {!isAdmin && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setShareOpen(true)}
                      >
                        <UploadSimpleIcon
                          className="h-3.5 w-3.5"
                          weight="regular"
                        />
                        <span>Share resource</span>
                      </Button>
                    )}
                  </>
                }
              />
            )}
          </section>

          {!isAdmin && ownPending.length > 0 && (
            <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--tc-ink)]">
                  Your pending uploads
                </h2>
                <span className="tc-meta-mono rounded-full bg-[var(--tc-subtle)] px-2.5 py-0.5 text-xs text-[var(--tc-muted)]">
                  {ownPending.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {ownPending.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-[var(--tc-muted)]">
                        {item.subjectName} · {item.originalFilename} · Pending
                        admin review
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void run(async () => {
                          await read(
                            await api.api.community.resources[':id'].$delete({
                              param: { id: item.id },
                            }),
                          );
                        }, 'Pending upload removed.')
                      }
                    >
                      <TrashIcon className="h-3.5 w-3.5" weight="regular" />
                      <span>Delete</span>
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          )}

          {isAdmin && (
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
          )}
        </>
      )}

      <Modal
        open={Boolean(userId && previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title ?? 'Resource preview'}
        eyebrow={previewItem?.subjectName}
        maxWidthClass="max-w-lg"
        footer={
          previewItem ? (
            <div className="flex items-center justify-between gap-3">
              <span className="tc-meta-mono text-xs text-[var(--tc-muted)]">
                {previewItem.mimeType === 'application/pdf' ? 'PDF' : 'Image'} ·{' '}
                {formatFileSize(previewItem.sizeBytes)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewItem(null)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void download(previewItem.id)}
                >
                  <DownloadSimpleIcon
                    className="h-3.5 w-3.5"
                    weight="regular"
                  />
                  <span>Download ({previewItem.downloadCount})</span>
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {previewItem && (
          <div className="w-full min-w-0 space-y-4">
            <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/75 p-4">
              <TactileIcon
                icon={PreviewIcon}
                accent="neutral"
                size="md"
                className="text-[var(--accent-ink)]"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">
                  {previewItem.originalFilename}
                </p>
                <p className="mt-0.5 text-xs text-[var(--tc-muted)]">
                  Uploaded by {previewItem.uploaderDisplayName} ·{' '}
                  <span className="tc-meta-mono">
                    {formatFileSize(previewItem.sizeBytes)}
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--tc-muted)]">
                Overview
              </p>
              <p className="rounded-2xl bg-[var(--tc-subtle)] p-4 text-sm leading-relaxed text-[var(--tc-ink)]">
                {previewItem.description ||
                  'Verified peer-submitted study material ready for offline review.'}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(userId && !isAdmin && shareOpen)}
        onClose={() => setShareOpen(false)}
        title="Submit a resource"
        subtitle="PDF, JPEG, or PNG up to 5 MiB. Uploads are reviewed before appearing in the library."
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShareOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" form="share-resource-form">
              Upload for review
            </Button>
          </div>
        }
      >
        <form
          id="share-resource-form"
          onSubmit={upload}
          className="grid gap-3.5"
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <SelectMenu
              label="Resource subject"
              name="subjectId"
              required
              defaultValue={subjects[0]?.id ?? ''}
              options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            />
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
        </form>
      </Modal>
    </AppShell>
  );
}
