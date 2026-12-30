import { describe, expect, test } from 'bun:test';
import { authorize, Profile, Verification } from './identity';

const learner = {
  userId: 'user-1',
  roles: ['learner'] as const,
  emailVerified: true,
};

describe('identity authorization', () => {
  test('requires an authenticated, verified actor', () => {
    expect(() => authorize(null)).toThrow('Authentication required');
    expect(() => authorize({ ...learner, emailVerified: false })).toThrow(
      'Access denied',
    );
  });
  test('enforces ownership, roles and blocks', () => {
    expect(() => authorize(learner, { ownerId: 'other' })).toThrow(
      'Access denied',
    );
    expect(() => authorize(learner, { roles: ['admin'] })).toThrow(
      'Access denied',
    );
    expect(() => authorize(learner, { blocked: true })).toThrow(
      'Access denied',
    );
    expect(authorize(learner, { ownerId: 'user-1' })).toEqual(learner);
  });
});

describe('profiles and verification', () => {
  test('constructs a public profile using an explicit allowlist', () => {
    const profile = Profile.create({
      userId: 'user-1',
      displayName: ' Ada ',
      program: 'CIT',
      yearLevel: '2',
      bio: null,
    });
    expect(profile.toPublic()).toEqual({
      userId: 'user-1',
      displayName: 'Ada',
      program: 'CIT',
      yearLevel: '2',
      bio: null,
    });
    expect(() =>
      Profile.create({
        userId: 'user-1',
        displayName: ' ',
        program: 'CIT',
        yearLevel: '2',
        bio: null,
      }),
    ).toThrow();
  });
  test('only pending verifications may be reviewed and proof may be purged after review', () => {
    const pending = Verification.submit({
      id: 'v1',
      userId: 'user-1',
      encryptedId: 'cipher',
      idHash: 'hash',
      proofKey: 'private/key',
    });
    expect(() => pending.purge()).toThrow();
    expect(() => pending.review('user-1', 'approved', new Date())).toThrow();
    const approved = pending.review(
      'admin-1',
      'approved',
      new Date('2026-01-01'),
    );
    expect(() => approved.review('admin-1', 'rejected', new Date())).toThrow();
    expect(approved.purge().data).toMatchObject({
      status: 'purged',
      proofKey: null,
    });
  });
});

test('keeps private bios out of public profiles and rejects identifier-like labels', () => {
  const profile = Profile.create({
    userId: 'u1',
    displayName: 'Ada',
    program: 'CIT',
    yearLevel: '2',
    bio: 'Private note',
  });
  expect(profile.data.bio).toBe('Private note');
  expect(profile.toPublic().bio).toBeNull();
  expect(() =>
    Profile.create({
      userId: 'u1',
      displayName: '12345678',
      program: 'CIT',
      yearLevel: '2',
      bio: null,
    }),
  ).toThrow();
  expect(() =>
    Profile.create({
      userId: 'u1',
      displayName: 'Ada',
      program: 'private/key',
      yearLevel: '2',
      bio: null,
    }),
  ).toThrow();
});
