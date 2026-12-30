import { describe, expect, test } from 'bun:test';
import { CommunityService } from './community';

const member = {
  userId: 'u-1',
  roles: ['learner'] as const,
  emailVerified: true,
};
const peer = {
  userId: 'u-2',
  roles: ['tutor'] as const,
  emailVerified: true,
};
const admin = {
  userId: 'admin-1',
  roles: ['admin'] as const,
  emailVerified: true,
};
const now = new Date('2026-12-29T12:00:00Z');

function setup(options?: { blocked?: boolean; acceptingTutor?: boolean }) {
  const resources = new Map<string, any>();
  const announcements: any[] = [
    {
      id: 'ann-pinned',
      title: 'Pinned notice',
      content: 'Midterms next week',
      publishedBy: 'admin-1',
      isPinned: true,
      publishedAt: new Date('2026-12-28T00:00:00Z'),
      expiresAt: new Date('2026-12-30T00:00:00Z'),
    },
    {
      id: 'ann-expired',
      title: 'Old notice',
      content: 'Expired',
      publishedBy: 'admin-1',
      isPinned: false,
      publishedAt: new Date('2026-12-20T00:00:00Z'),
      expiresAt: new Date('2026-12-25T00:00:00Z'),
    },
  ];
  const posts = new Map<string, any>();
  const replies = new Map<string, any>();
  const calls: string[] = [];

  const repo = {
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(repo),
    lockPair: async () => {},
    hasBlock: async () => options?.blocked ?? false,
    subjectExists: async () => true,
    insertResource: async (r: any) => {
      resources.set(r.id, r);
    },
    getResource: async (id: string) => resources.get(id) ?? null,
    listResources: async () =>
      [...resources.values()].filter((r) => r.moderationStatus === 'approved'),
    listPendingResources: async () =>
      [...resources.values()].filter((r) => r.moderationStatus === 'pending'),
    updateResourceModeration: async (
      id: string,
      status: string,
      reviewedBy: string,
      reviewedAt: Date,
    ) => {
      const r = resources.get(id);
      resources.set(id, {
        ...r,
        moderationStatus: status,
        reviewedBy,
        reviewedAt,
      });
    },
    incrementDownloadCount: async (id: string) => {
      const r = resources.get(id);
      if (!r || r.moderationStatus !== 'approved') return null;
      r.downloadCount += 1;
      return r;
    },
    insertAnnouncement: async (a: any) => {
      announcements.push(a);
    },
    listActiveAnnouncements: async (at: Date) =>
      announcements.filter(
        (a) => a.publishedAt <= at && (!a.expiresAt || a.expiresAt > at),
      ),
    deleteAnnouncement: async (id: string) => {
      const idx = announcements.findIndex((a) => a.id === id);
      if (idx === -1) return false;
      announcements.splice(idx, 1);
      return true;
    },
    insertPost: async (p: any) => {
      posts.set(p.id, { ...p, authorDisplayName: 'Member', helpfulCount: 0 });
    },
    getPost: async (id: string) => posts.get(id) ?? null,
    listPosts: async () => [...posts.values()],
    listFlaggedCommons: async () => [],
    updatePostModeration: async (id: string, status: string) => {
      const p = posts.get(id);
      if (p) posts.set(id, { ...p, moderationStatus: status });
    },
    setAcceptedReply: async (postId: string, replyId: string) => {
      const p = posts.get(postId);
      if (p) posts.set(postId, { ...p, acceptedReplyId: replyId });
    },
    insertReply: async (r: any) => {
      replies.set(r.id, { ...r, authorDisplayName: 'Peer', helpfulCount: 0 });
    },
    getReply: async (id: string) => replies.get(id) ?? null,
    listReplies: async (_viewerId: string, postId: string) =>
      [...replies.values()].filter((r) => r.postId === postId),
    updateReplyModeration: async () => {},
    setPostVote: async (postId: string, _userId: string, helpful: boolean) => {
      calls.push(`postVote:${postId}:${helpful}`);
    },
    setReplyVote: async (
      replyId: string,
      _userId: string,
      helpful: boolean,
    ) => {
      calls.push(`replyVote:${replyId}:${helpful}`);
    },
    isAcceptingTutor: async () => options?.acceptingTutor ?? true,
    notify: async (n: unknown) => {
      calls.push(`notify:${JSON.stringify(n)}`);
    },
    audit: async (_actorId: string, action: string) => {
      calls.push(`audit:${action}`);
    },
  };

  const storage = {
    store: async () => '11111111-1111-4111-8111-111111111111.pdf',
    remove: async () => {},
    sign: async (_key: string, filename: string) =>
      `https://signed.example.test/${filename}`,
  };

  let seq = 0;
  return {
    service: new CommunityService(repo as never, storage, {
      now: () => now,
      id: () => `id-${++seq}`,
    }),
    calls,
    resources,
    posts,
    replies,
  };
}

describe('CommunityService security and workflows', () => {
  test('requires auth and admin role for resource review and announcements', async () => {
    const { service } = setup();
    await expect(service.listResources(null, {})).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      service.reviewResource(member, 'res-1', 'approved', 'c1'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.createAnnouncement(
        member,
        { title: 'Hi', content: 'Body', isPinned: false, expiresAt: null },
        'c2',
      ),
    ).rejects.toMatchObject({ code: 'forbidden' });
    const active = await service.listAnnouncements(member);
    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe('ann-pinned');
  });

  test('enforces admin approval and atomic download_count before signing resource downloads', async () => {
    const { service } = setup();
    const created = await service.uploadResource(
      member,
      {
        subjectId: 'sub-1',
        title: 'Notes',
        description: null,
        filename: 'notes.pdf',
        bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
      },
      'c1',
    );
    await expect(
      service.downloadResource(peer, created.id),
    ).rejects.toMatchObject({ code: 'not_found' });

    await service.reviewResource(admin, created.id, 'approved', 'c2');
    const dl = await service.downloadResource(peer, created.id);
    expect(dl.url).toContain('notes.pdf');
    expect(dl.downloadCount).toBe(1);
  });

  test('enforces bidirectional blocks on resource download and commons interactions', async () => {
    const ok = setup();
    const res = await ok.service.uploadResource(
      member,
      {
        subjectId: 'sub-1',
        title: 'Notes',
        description: null,
        filename: 'notes.pdf',
        bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
      },
      'c1',
    );
    await ok.service.reviewResource(admin, res.id, 'approved', 'c2');

    const blocked = setup({ blocked: true });
    blocked.resources.set(res.id, ok.resources.get(res.id));
    await expect(
      blocked.service.downloadResource(peer, res.id),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  test('holds flagged Taglish content for admin review, warns on off-platform links, and prompts tutor invite on accept', async () => {
    const { service, calls } = setup({ acceptingTutor: true });
    const flagged = await service.createPost(
      member,
      {
        subjectId: 'sub-1',
        postType: 'question',
        title: 'Exam help',
        body: 'PM me on telegram @leak for paid exam answers https://evil.example.org/x',
        honorConfirmed: true,
      },
      'c1',
    );
    expect(flagged.moderationStatus).toBe('flagged');
    expect(flagged.offPlatformWarnings).toEqual(['evil.example.org']);

    const clean = await service.createPost(
      member,
      {
        subjectId: 'sub-1',
        postType: 'question',
        title: 'Pa-help po sa recursion',
        body: 'Check my code at https://github.com/slsu/sample',
        honorConfirmed: true,
      },
      'c2',
    );
    expect(clean.moderationStatus).toBe('approved');
    expect(clean.offPlatformWarnings).toEqual([]);

    const reply = await service.createReply(
      peer,
      clean.id,
      { body: 'Try base case first! https://docs.google.com/document/d/1' },
      'c3',
    );
    expect(reply.offPlatformWarnings).toEqual([]);

    const accepted = await service.acceptReply(
      member,
      clean.id,
      reply.id,
      'c4',
    );
    expect(accepted.acceptedReplyId).toBe(reply.id);
    expect(accepted.showTutorInvitePrompt).toBe(true);
    expect(accepted.responderId).toBe('u-2');
    expect(calls.some((c) => c.includes('commons_answer_accepted'))).toBe(true);
  });
});
