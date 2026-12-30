import { expect, test } from 'bun:test';
import { createIdentityRuntime } from './identity-runtime';
import { PrivateProofStorage } from './proof-storage';

test('initializes Better Auth and handles an anonymous session without a database connection', async () => {
  const runtime = createIdentityRuntime({
    APP_ORIGIN: 'https://web.example.test',
    BETTER_AUTH_URL: 'https://web.example.test',
    BETTER_AUTH_SECRET: 'test-only-secret-with-at-least-32-characters',
    FIELD_ENCRYPTION_KEY_B64: Buffer.alloc(32, 1).toString('base64'),
    STUDENT_ID_HMAC_SECRET: Buffer.alloc(32, 2).toString('base64'),
    DATABASE_URL: 'postgres://test:test@127.0.0.1:1/test',
    POLICY_VERSION: 'test-v1',
    PRIVACY_POLICY_URL: 'https://web.example.test/privacy',
    TERMS_POLICY_URL: 'https://web.example.test/terms',
  });
  try {
    const response = await runtime.authHandler(
      new Request('https://web.example.test/api/auth/get-session'),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
    expect(await runtime.sessionActor(new Headers())).toBeNull();
  } finally {
    await runtime.close();
  }
});

test('requires a clean scan and a private bucket before storing proof', async () => {
  const calls: string[] = [];
  const fetcher = async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('scan.example.test'))
      return Response.json({ status: 'clean' });
    if (url.includes('/bucket/')) return Response.json({ public: true });
    throw new Error('Unexpected upload');
  };
  const storage = new PrivateProofStorage(
    {
      url: 'https://storage.example.test',
      serviceKey: 'test-key',
      bucket: 'proofs',
      scanUrl: 'https://scan.example.test/scan',
      scanToken: 'test-token',
    },
    fetcher,
  );
  await expect(
    storage.store(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
  ).rejects.toMatchObject({ code: 'unavailable' });
  expect(calls).toHaveLength(2);
});

test('rejects unclean scans before contacting storage', async () => {
  const calls: string[] = [];
  const fetcher = async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return Response.json({ status: 'infected' });
  };
  const storage = new PrivateProofStorage(
    {
      url: 'https://storage.example.test',
      serviceKey: 'test-key',
      bucket: 'proofs',
      scanUrl: 'https://scan.example.test/scan',
      scanToken: 'test-token',
    },
    fetcher,
  );
  await expect(
    storage.store(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
  ).rejects.toMatchObject({ code: 'invalid' });
  expect(calls).toHaveLength(1);
});
