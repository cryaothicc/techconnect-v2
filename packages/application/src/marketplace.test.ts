import { describe, expect, test } from 'bun:test';
import { MarketplaceService } from './marketplace';

const learner = {
  userId: 'learner',
  roles: ['learner'] as const,
  emailVerified: true,
};
const tutor = {
  userId: 'tutor',
  roles: ['learner', 'tutor'] as const,
  emailVerified: true,
};
const now = new Date('2026-12-29T01:00:00Z');
const intent = {
  tutorId: 'tutor',
  subjectId: 'subject',
  topicTitle: 'Loops',
  problemDescription: 'Help with loops',
  honorConfirmed: true,
  mode: 'scheduled' as const,
  startsAt: '2026-12-29T02:00:00Z',
  durationMinutes: 60,
};
function setup(blocked = false) {
  const writes: string[] = [];
  let saved: unknown = null;
  const repo = {
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(repo),
    lockPair: async () => {},
    audit: async () => {},
    hasBlock: async () => blocked,
    getTutor: async () => ({
      userId: 'tutor',
      verified: true,
      listed: true,
      accepting: true,
      onlineForInstant: true,
      subjectIds: ['subject'],
    }),
    getAvailability: async () => ({ weekly: [], overrides: [] }),
    insertBooking: async (b: unknown) => {
      saved = b;
      writes.push('booking');
    },
    getBooking: async () => saved,
    updateBooking: async () => {
      writes.push('update');
    },
    notify: async () => {
      writes.push('notification');
    },
    setFavorite: async () => {
      writes.push('favorite');
    },
    searchTutors: async () => [],
    listFavorites: async () => [],
  };
  const attachments = {
    store: async () => 'key',
    remove: async () => {},
    sign: async () => 'url',
  };
  const service = new MarketplaceService(repo as never, attachments, {
    now: () => now,
    id: () => 'booking',
  });
  return { service, writes };
}
describe('marketplace authorization', () => {
  test('requires authentication and verified identities', async () => {
    const { service } = setup();
    await expect(service.book(null, intent, 'c')).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      service.book({ ...learner, emailVerified: false }, intent, 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
  test('blocks prevent bookings and favorites without side effects', async () => {
    const { service, writes } = setup(true);
    await expect(service.book(learner, intent, 'c')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(
      service.favorite(learner, 'tutor', true, 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    expect(writes).toEqual([]);
  });
  test('rejects actions by strangers and tutors whose role was revoked', async () => {
    const { service } = setup();
    await service.book(learner, intent, 'c');
    await expect(
      service.act({ ...learner, userId: 'stranger' }, 'booking', 'cancel', 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.act({ ...tutor, roles: ['learner'] }, 'booking', 'confirm', 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
  test('requires honor confirmation and restricts transitions to participants', async () => {
    const { service, writes } = setup();
    await expect(
      service.book(learner, { ...intent, honorConfirmed: false }, 'c'),
    ).rejects.toMatchObject({ code: 'invalid' });
    await service.book(learner, intent, 'c');
    await expect(
      service.act(learner, 'booking', 'confirm', 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await service.act(tutor, 'booking', 'confirm', 'c');
    expect(writes).toContain('update');
  });
});
