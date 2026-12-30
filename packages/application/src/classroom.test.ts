import { describe, expect, test } from 'bun:test';
import { ClassroomService } from './classroom';
import type { ObserverRecord } from './classroom-ports';

const learner = {
  userId: 'l',
  roles: ['learner'] as const,
  emailVerified: true,
};
const tutor = { userId: 't', roles: ['tutor'] as const, emailVerified: true };
const observer = {
  userId: 'o',
  roles: ['learner'] as const,
  emailVerified: true,
};
const baseNow = new Date('2026-12-29T02:00:00Z');
function setup(options?: {
  blocked?: boolean;
  status?: 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  allowObservers?: boolean;
  completedAt?: Date | null;
  now?: Date;
  boardConflict?: boolean;
  failAssetInsert?: boolean;
}) {
  let currentNow = options?.now ?? baseNow;
  const session = {
    id: 's',
    learnerId: 'l',
    tutorId: 't',
    status: options?.status ?? ('in_progress' as const),
    allowObservers: options?.allowObservers ?? true,
    startsAt: new Date('2026-12-29T01:00:00Z'),
    endsAt: new Date('2026-12-29T03:00:00Z'),
    completedAt: options?.completedAt ?? null,
  };
  const consents = new Map<string, ObserverRecord>([
    [
      'o',
      {
        userId: 'o',
        status: 'approved',
        learnerApprovedAt: baseNow,
        tutorApprovedAt: baseNow,
      },
    ],
  ]);
  const calls: string[] = [];
  const storedAssets = new Map<
    string,
    { id: string; originalName: string; storageKey: string }
  >();
  const savedLogs: unknown[] = [];
  const savedReviews: unknown[] = [];
  const repo = {
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(repo),
    lockSession: async () => {},
    lockPair: async () => {},
    getSession: async () => session,
    hasBlock: async () => options?.blocked ?? false,
    getObserver: async (_s: string, u: string) => consents.get(u) ?? null,
    saveObserver: async (_s: string, v: ObserverRecord) => {
      consents.set(v.userId, v);
    },
    markRemoved: async () => {},
    listObservers: async () => [...consents.values()],
    setAllowObservers: async (_s: string, allow: boolean) => {
      session.allowObservers = allow;
    },
    listMessages: async () => {
      calls.push('messages');
      return [];
    },
    addMessage: async (_s: string, m: unknown) => {
      calls.push('addMessage');
      return m;
    },
    getBoard: async () => {
      calls.push('board');
      return null;
    },
    saveBoard: async () => !(options?.boardConflict ?? false),
    listAssets: async () => [...storedAssets.values()],
    getAsset: async (_s: string, id: string) => storedAssets.get(id) ?? null,
    addAsset: async (
      _s: string,
      a: { id: string; originalName: string; storageKey: string },
    ) => {
      if (options?.failAssetInsert) throw new Error('db failure');
      storedAssets.set(a.id, a);
    },
    listLogs: async () => savedLogs,
    saveLog: async (_s: string, log: unknown) => {
      savedLogs.push(log);
    },
    saveReview: async (_s: string, r: unknown) => {
      savedReviews.push(r);
    },
    listReviews: async () => savedReviews,
    audit: async () => {},
  };
  const video = {
    issue: async (input: { observer: boolean; ttlSeconds: number }) => {
      calls.push(
        `issue:${input.observer ? 'observer' : 'participant'}:${input.ttlSeconds}`,
      );
      return { token: 'token', url: 'wss://example.test' };
    },
    remove: async () => {
      calls.push('remove');
    },
    close: async () => {},
  };
  const assets = {
    store: async () => {
      calls.push('storeAsset');
      return '11111111-1111-4111-8111-111111111111.png';
    },
    remove: async (key: string) => {
      calls.push(`removeAsset:${key}`);
    },
    sign: async (key: string, filename?: string) => {
      calls.push(`signAsset:${key}:${filename ?? ''}`);
      return 'https://signed.example.test/asset';
    },
  };
  return {
    service: new ClassroomService(
      repo as never,
      video,
      { now: () => currentNow, id: () => 'id-1' },
      assets,
    ),
    setNow: (next: Date) => {
      currentNow = next;
    },
    calls,
    consents,
    savedLogs,
    savedReviews,
  };
}
describe('classroom authorization', () => {
  test('rejects missing sessions and outsiders', async () => {
    const { service } = setup();
    await expect(service.messages(null, 's')).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      service.whiteboard({ ...observer, userId: 'x' }, 's'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.setObservers(observer, 's', false),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
  test('blocks deny tokens, messages and boards before reads', async () => {
    const { service, calls } = setup({ blocked: true });
    await expect(service.join(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(service.messages(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(service.whiteboard(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(calls).toEqual([]);
  });
  test('revocation denies token refresh and reads immediately', async () => {
    const { service, calls } = setup();
    await service.decideObserver(learner, 's', 'o', 'revoke');
    expect(calls).toContain('remove');
    await expect(service.join(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(service.messages(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(service.whiteboard(observer, 's')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(
      service.decideObserver(observer, 's', 'o', 'approve'),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
  test('issues short-lived LiveKit tokens and restricts observers from writing', async () => {
    const { service, calls } = setup();
    await service.join(learner, 's');
    await service.join(observer, 's');
    expect(calls).toContain('issue:participant:120');
    expect(calls).toContain('issue:observer:120');
    await expect(
      service.sendMessage(observer, 's', 'hi'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.saveWhiteboard(observer, 's', { elements: [], grid: false }, 0),
    ).rejects.toMatchObject({ code: 'forbidden' });
    const info = await service.info(learner, 's');
    expect(info.canWriteWhiteboard).toBe(true);
    const obsInfo = await service.info(observer, 's');
    expect(obsInfo.canWriteWhiteboard).toBe(false);
  });
  test('enforces whiteboard optimistic concurrency and message 24h lock', async () => {
    const { service, setNow } = setup({ boardConflict: true });
    await expect(
      service.saveWhiteboard(tutor, 's', { elements: [], grid: true }, 1),
    ).rejects.toMatchObject({ code: 'conflict' });
    const locked = setup({
      status: 'completed',
      completedAt: baseNow,
      now: new Date(baseNow.getTime() + 24 * 3600000),
    });
    await expect(
      locked.service.sendMessage(learner, 's', 'too late'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      locked.service.uploadAsset(learner, 's', 'note.png', new Uint8Array([1])),
    ).rejects.toMatchObject({ code: 'forbidden' });
    setNow(baseNow);
  });
  test('signs asset downloads with original filename and cleans up failed DB writes', async () => {
    const ok = setup();
    const uploaded = await ok.service.uploadAsset(
      learner,
      's',
      'diagram?.png',
      new Uint8Array([1, 2, 3]),
    );
    expect(uploaded.originalName).toBe('diagram_.png');
    await ok.service.downloadAsset(tutor, 's', uploaded.id);
    expect(ok.calls).toContain(
      'signAsset:11111111-1111-4111-8111-111111111111.png:diagram_.png',
    );
    const failing = setup({ failAssetInsert: true });
    await expect(
      failing.service.uploadAsset(
        learner,
        's',
        'fail.png',
        new Uint8Array([1, 2, 3]),
      ),
    ).rejects.toThrow();
    expect(failing.calls).toContain(
      'removeAsset:11111111-1111-4111-8111-111111111111.png',
    );
  });
  test('restricts logs and reviews to completed sessions and participants', async () => {
    const live = setup({ status: 'in_progress' });
    await expect(
      live.service.saveLog(tutor, 's', {
        topicsCovered: 'Loops',
        accomplishments: null,
        homework: null,
        nextSteps: null,
      }),
    ).rejects.toMatchObject({ code: 'conflict' });
    const done = setup({ status: 'completed', completedAt: baseNow });
    await expect(
      done.service.saveLog(tutor, 's', {
        topicsCovered: '   ',
        accomplishments: null,
        homework: null,
        nextSteps: null,
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
    await done.service.saveLog(tutor, 's', {
      topicsCovered: 'Loops',
      accomplishments: 'Solved exercises',
      homework: null,
      nextSteps: 'Practice arrays',
    });
    expect(done.savedLogs).toHaveLength(1);
    await expect(
      done.service.review(learner, 's', {
        rating: 5,
        comment: 'Great',
        tags: ['unknown_tag'],
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
    await done.service.review(learner, 's', {
      rating: 5,
      comment: 'Great',
      tags: ['clear_explanations', 'on_time'],
    });
    expect(done.savedReviews).toHaveLength(1);
  });
});
