import { describe, expect, mock, test } from 'bun:test';
import { IdentityService } from './identity-service';

const learner = {
  userId: 'u1',
  roles: ['learner'] as const,
  emailVerified: true,
};
const other = {
  userId: 'u2',
  roles: ['learner'] as const,
  emailVerified: true,
};
const admin = {
  userId: 'admin',
  roles: ['admin'] as const,
  emailVerified: true,
};
const profileInput = {
  displayName: 'Ada',
  program: 'CIT',
  yearLevel: '2' as const,
  bio: null,
};

function setup() {
  const profiles = new Map<string, unknown>();
  const verifications = new Map<string, unknown>();
  const consents = new Set<string>();
  const blocks = new Set<string>();
  const audits: unknown[] = [];
  const verified = new Set<string>();
  const repo = {
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(repo),
    userExists: async () => true,
    setMemberVerified: async (id: string, value: boolean) => {
      if (value) verified.add(id);
      else verified.delete(id);
    },
    isMemberVerified: async (id: string) => verified.has(id),
    latestVerification: async (id: string) =>
      [...verifications.values()].find(
        (v) => (v as { userId: string }).userId === id,
      ) ?? null,
    pendingVerifications: async () => [...verifications.values()],
    getRoles: async () => ['learner'],
    ensureLearner: async () => {},
    hasBlock: async (a: string, b: string) =>
      blocks.has(a + ':' + b) || blocks.has(b + ':' + a),
    getProfile: async (id: string) => profiles.get(id) ?? null,
    putProfile: async (p: { userId: string }) => {
      profiles.set(p.userId, p);
    },
    hasConsent: async (id: string, type: string, version: string) =>
      consents.has(id + ':' + type + ':' + version),
    putConsent: async (id: string, type: string, version: string) => {
      consents.add(id + ':' + type + ':' + version);
    },
    revokeConsent: async (id: string, type: string, version: string) => {
      consents.delete(id + ':' + type + ':' + version);
    },
    resubmitVerification: async (v: { id: string }) => {
      verifications.set(v.id, v);
    },
    putVerification: async (v: { id: string }) => {
      verifications.set(v.id, v);
    },
    getVerification: async (id: string) => verifications.get(id) ?? null,
    updateVerification: async (v: { id: string }) => {
      verifications.set(v.id, v);
    },
    setBlock: async (a: string, b: string) => {
      blocks.add(a + ':' + b);
    },
    removeBlock: async (a: string, b: string) => {
      blocks.delete(a + ':' + b);
    },
    grantTutor: async () => {},
    appendAudit: async (event: unknown) => {
      audits.push(event);
    },
  };
  const protector = {
    reveal: mock(async (_value: string) => '123456'),
    protect: mock(async (_id: string) => ({
      encryptedId: 'cipher',
      idHash: 'hash',
    })),
  };
  const proofs = {
    store: mock(async (_bytes: Uint8Array) => 'private/key'),
    remove: mock(async (_key: string) => {}),
    sign: mock(async (_key: string) => 'signed'),
  };
  const clock = { now: () => new Date('2026-12-29T00:00:00Z'), id: () => 'v1' };
  const service = new IdentityService(
    repo as never,
    protector,
    proofs,
    'v1',
    clock,
  );
  return {
    service,
    repo,
    profiles,
    verifications,
    consents,
    blocks,
    audits,
    protector,
    proofs,
  };
}

describe('identity use cases', () => {
  test('returns 401 for missing sessions and 403 for ownership or role violations', async () => {
    const { service } = setup();
    await expect(service.getPublicProfile(null, 'u1')).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      service.updateProfile(learner, 'u2', profileInput, 'c1'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(service.grantTutor(learner, 'u2', 'c1')).rejects.toMatchObject(
      { code: 'forbidden' },
    );
    await expect(
      service.grantTutor(admin, 'admin', 'c1'),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
  test('blocks prevent reads in either direction', async () => {
    const { service, profiles } = setup();
    profiles.set('u2', { userId: 'u2', ...profileInput });
    await service.consent(
      other,
      { type: 'privacy_policy', version: 'v1', accepted: true },
      'p1',
    );
    await service.consent(
      other,
      { type: 'terms_and_honor_code', version: 'v1', accepted: true },
      'p2',
    );
    await service.block(other, 'u1', 'c1');
    await expect(service.getPublicProfile(learner, 'u2')).rejects.toMatchObject(
      { code: 'forbidden' },
    );
    await service.unblock(other, 'u1', 'c2');
    await expect(
      service.getPublicProfile(learner, 'u2'),
    ).resolves.toMatchObject({ userId: 'u2' });
  });
  test('requires current consent and excludes private fields from profiles and audit', async () => {
    const { service, profiles, audits } = setup();
    await expect(
      service.updateProfile(learner, 'u1', profileInput, 'c1'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await service.consent(
      learner,
      { type: 'privacy_policy', version: 'v1', accepted: true },
      'c2',
    );
    await service.consent(
      learner,
      { type: 'terms_and_honor_code', version: 'v1', accepted: true },
      'c3',
    );
    await service.updateProfile(learner, 'u1', profileInput, 'c4');
    profiles.set('u1', {
      userId: 'u1',
      ...profileInput,
      email: 'private@example.test',
      studentId: 'secret',
      proofKey: 'private/key',
    });
    expect(await service.getPublicProfile(other, 'u1')).toEqual({
      userId: 'u1',
      ...profileInput,
    });
    expect(JSON.stringify(audits)).not.toContain('private@example.test');
    await expect(
      service.consent(
        learner,
        { type: 'privacy_policy', version: 'old', accepted: true },
        'c5',
      ),
    ).rejects.toMatchObject({ code: 'invalid' });
  });
  test('protects student IDs, restricts review and purges private proof', async () => {
    const { service, verifications, proofs, audits } = setup();
    await service.consent(
      learner,
      { type: 'privacy_policy', version: 'v1', accepted: true },
      'p1',
    );
    await service.consent(
      learner,
      { type: 'terms_and_honor_code', version: 'v1', accepted: true },
      'p2',
    );
    await service.updateProfile(learner, 'u1', profileInput, 'p3');
    await service.submitVerification(
      learner,
      { studentId: '123456', proof: new Uint8Array([1]) },
      'c1',
    );
    expect(verifications.get('v1')).toMatchObject({
      encryptedId: 'cipher',
      idHash: 'hash',
      proofKey: 'private/key',
      status: 'pending',
    });
    expect(JSON.stringify([...verifications.values()])).not.toContain('123456');
    await expect(
      service.reviewVerification(other, 'v1', 'approved', 'c2'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await service.reviewVerification(admin, 'v1', 'approved', 'c3');
    await service.purgeProof(admin, 'v1', 'c4');
    expect(proofs.remove).toHaveBeenCalledWith('private/key');
    expect(verifications.get('v1')).toMatchObject({
      status: 'purged',
      proofKey: null,
    });
    expect(JSON.stringify(audits)).not.toContain('123456');
  });
});

test('allows a rejected applicant to resubmit after the old proof is purged', async () => {
  const { service, verifications } = setup();
  await service.consent(
    learner,
    { type: 'privacy_policy', version: 'v1', accepted: true },
    'p1',
  );
  await service.consent(
    learner,
    { type: 'terms_and_honor_code', version: 'v1', accepted: true },
    'p2',
  );
  await service.updateProfile(learner, 'u1', profileInput, 'p3');
  await service.submitVerification(
    learner,
    { studentId: '123456', proof: new Uint8Array([1]) },
    'p4',
  );
  await service.reviewVerification(admin, 'v1', 'rejected', 'p5');
  await service.purgeProof(admin, 'v1', 'p6');
  await service.submitVerification(
    learner,
    { studentId: '123457', proof: new Uint8Array([1]) },
    'p7',
  );
  expect(verifications.get('v1')).toMatchObject({
    status: 'pending',
    reviewedBy: null,
  });
});
