import { describe, expect, test } from 'bun:test';
import { LiveKitGateway } from './livekit-gateway';

describe('LiveKitGateway', () => {
  const gateway = new LiveKitGateway({
    url: 'wss://livekit.example.test',
    key: 'devkey',
    secret: 'secret-key-with-sufficient-entropy-for-jwt-signing',
    cloudRevocation: true,
  });

  test('rejects missing config or insecure ws URLs', async () => {
    const insecure = new LiveKitGateway({
      url: 'ws://livekit.example.test',
      key: 'devkey',
      secret: 'secret-key-with-sufficient-entropy-for-jwt-signing',
      cloudRevocation: true,
    });
    await expect(
      insecure.issue({
        room: 'techconnect-1',
        identity: 'user-1',
        observer: false,
        ttlSeconds: 120,
      }),
    ).rejects.toMatchObject({ code: 'unavailable' });
  });

  test('requires cloud revocation when issuing observer tokens', async () => {
    const selfHosted = new LiveKitGateway({
      url: 'wss://livekit.example.test',
      key: 'devkey',
      secret: 'secret-key-with-sufficient-entropy-for-jwt-signing',
      cloudRevocation: false,
    });
    await expect(
      selfHosted.issue({
        room: 'techconnect-1',
        identity: 'obs-1',
        observer: true,
        ttlSeconds: 120,
      }),
    ).rejects.toMatchObject({ code: 'unavailable' });
    const participant = await selfHosted.issue({
      room: 'techconnect-1',
      identity: 'user-1',
      observer: false,
      ttlSeconds: 120,
    });
    expect(participant.token.split('.')).toHaveLength(3);
  });

  test('issues short-lived JWTs with observer publish restriction', async () => {
    const obs = await gateway.issue({
      room: 'techconnect-room',
      identity: 'obs-1',
      observer: true,
      ttlSeconds: 600,
    });
    const part = await gateway.issue({
      room: 'techconnect-room',
      identity: 'user-1',
      observer: false,
      ttlSeconds: 120,
    });
    const decode = (jwt: string) =>
      JSON.parse(
        Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8'),
      ) as {
        exp: number;
        nbf?: number;
        iat?: number;
        video?: { room: string; canPublish?: boolean; canSubscribe?: boolean };
      };
    const obsClaims = decode(obs.token);
    const partClaims = decode(part.token);
    expect(
      obsClaims.exp - (obsClaims.nbf ?? obsClaims.iat ?? 0),
    ).toBeLessThanOrEqual(120);
    expect(obsClaims.video?.canPublish).toBe(false);
    expect(obsClaims.video?.canSubscribe).toBe(true);
    expect(partClaims.video?.canPublish).toBe(true);
    expect(obs.url).toBe('wss://livekit.example.test');
  });
});
