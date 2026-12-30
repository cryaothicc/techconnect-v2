import { passkey } from '@better-auth/passkey';
import {
  ClassroomService,
  CommunityService,
  IdentityService,
  MarketplaceService,
  SafetyService,
} from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { BookingAttachments } from './booking-attachments';
import { DrizzleClassroomRepository } from './classroom-repository';
import { DrizzleCommunityRepository } from './community-repository';
import * as schema from './db/schema';
import { DrizzleIdentityRepository } from './identity-repository';
import { LiveKitGateway } from './livekit-gateway';
import { DrizzleMarketplaceRepository } from './marketplace-repository';
import { PrivateProofStorage } from './proof-storage';
import { ResourceStorage } from './resource-storage';
import { DrizzleSafetyRepository } from './safety-repository';
import { SafetyMediaStorage } from './safety-storage';
import { SessionAssets } from './session-assets';
import { StudentIdCrypto } from './student-id-crypto';

type Environment = Record<string, string | undefined>;
function required(env: Environment, key: string) {
  const value = env[key]?.trim();
  if (!value) throw new Error('Missing configuration: ' + key);
  return value;
}
function origin(value: string) {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname)
      ))
  )
    throw new Error('A secure origin is required');
  return url.origin;
}
function keyBytes(value: string) {
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64').replace(/=+$/, '') !== value.replace(/=+$/, ''))
    throw new Error('Invalid key encoding');
  return bytes;
}
function policyUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Policy URLs must use HTTPS');
  return url.toString();
}

export function createIdentityRuntime(env: Environment = process.env) {
  const appOrigin = origin(required(env, 'APP_ORIGIN'));
  const authOrigin = origin(required(env, 'BETTER_AUTH_URL'));
  const allowedOrigins = [
    ...new Set([
      appOrigin,
      authOrigin,
      ...(env.CORS_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map(origin),
    ]),
  ];
  const secret = required(env, 'BETTER_AUTH_SECRET');
  if (secret.length < 32)
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  const protector = new StudentIdCrypto(
    keyBytes(required(env, 'FIELD_ENCRYPTION_KEY_B64')),
    keyBytes(required(env, 'STUDENT_ID_HMAC_SECRET')),
  );
  const policy = {
    version: required(env, 'POLICY_VERSION'),
    privacyUrl: policyUrl(required(env, 'PRIVACY_POLICY_URL')),
    termsUrl: policyUrl(required(env, 'TERMS_POLICY_URL')),
  };
  const googleId = env.GOOGLE_CLIENT_ID?.trim();
  const googleSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!!googleId !== !!googleSecret)
    throw new Error('Both Google OAuth credentials are required');
  const url = required(env, 'DATABASE_URL');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(
    new URL(url).hostname,
  );
  const client = postgres(url, {
    max: 10,
    prepare: false,
    ...(local ? {} : { ssl: 'require' as const }),
  });
  const db = drizzle(client, { schema });
  const repo = new DrizzleIdentityRepository(db);
  const proofs = new PrivateProofStorage({
    url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    bucket: env.SUPABASE_STORAGE_BUCKET_VERIFICATIONS ?? '',
    scanUrl: env.PROOF_SCAN_URL ?? '',
    scanToken: env.PROOF_SCAN_TOKEN ?? '',
  });
  const service = new IdentityService(repo, protector, proofs, policy.version, {
    now: () => new Date(),
    id: () => crypto.randomUUID(),
  });
  const marketplace = new MarketplaceService(
    new DrizzleMarketplaceRepository(db, policy.version),
    new BookingAttachments(
      new PrivateProofStorage({
        url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
        serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        bucket: env.SUPABASE_STORAGE_BUCKET_BOOKING_SCREENSHOTS ?? '',
        scanUrl: env.PROOF_SCAN_URL ?? '',
        scanToken: env.PROOF_SCAN_TOKEN ?? '',
      }),
    ),
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  const community = new CommunityService(
    new DrizzleCommunityRepository(db),
    new ResourceStorage(
      new PrivateProofStorage({
        url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
        serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        bucket: env.SUPABASE_STORAGE_BUCKET_RESOURCES ?? '',
        scanUrl: env.PROOF_SCAN_URL ?? '',
        scanToken: env.PROOF_SCAN_TOKEN ?? '',
      }),
    ),
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  const safety = new SafetyService(
    new DrizzleSafetyRepository(db),
    protector,
    new SafetyMediaStorage(
      new PrivateProofStorage({
        url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
        serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        bucket: env.SUPABASE_STORAGE_BUCKET_TIPS ?? '',
        scanUrl: env.PROOF_SCAN_URL ?? '',
        scanToken: env.PROOF_SCAN_TOKEN ?? '',
      }),
      ['image/png', 'image/jpeg', 'application/pdf'],
    ),
    new SafetyMediaStorage(
      new PrivateProofStorage({
        url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
        serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        bucket: env.SUPABASE_STORAGE_BUCKET_CERTIFICATES ?? '',
        scanUrl: env.PROOF_SCAN_URL ?? '',
        scanToken: env.PROOF_SCAN_TOKEN ?? '',
      }),
      ['application/pdf'],
    ),
    {
      kofiUrl: env.VITE_PLATFORM_KOFI_URL,
      githubSponsorsUrl: env.VITE_PLATFORM_GITHUB_SPONSORS_URL,
      platformQrEnabled: env.VITE_PLATFORM_QR_PH_ENABLED === 'true',
      platformQrObjectKey: env.PLATFORM_QR_PH_OBJECT_KEY,
    },
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  const video = new LiveKitGateway({
    url: env.LIVEKIT_URL ?? '',
    key: env.LIVEKIT_API_KEY ?? '',
    secret: env.LIVEKIT_API_SECRET ?? '',
    cloudRevocation: env.LIVEKIT_CLOUD_TOKEN_REVOCATION === '1',
  });
  const classroom = new ClassroomService(
    new DrizzleClassroomRepository(db),
    video,
    { now: () => new Date(), id: () => crypto.randomUUID() },
    new SessionAssets(
      new PrivateProofStorage({
        url: env.SUPABASE_URL ? origin(env.SUPABASE_URL) : '',
        serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        bucket: env.SUPABASE_STORAGE_BUCKET_SESSION_ASSETS ?? '',
        scanUrl: env.PROOF_SCAN_URL ?? '',
        scanToken: env.PROOF_SCAN_TOKEN ?? '',
      }),
    ),
  );
  let retrying = false;
  const retryTimer = setInterval(() => {
    if (retrying) return;
    retrying = true;
    void classroom
      .retryRemovals()
      .catch(() => {})
      .finally(() => {
        retrying = false;
      });
  }, 15000);
  retryTimer.unref();
  const auth = betterAuth({
    baseURL: authOrigin,
    basePath: '/api/auth',
    secret,
    trustedOrigins: allowedOrigins,
    database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
    advanced: {
      useSecureCookies: true,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
      },
      database: { joins: true, transaction: true },
    },
    account: { accountLinking: { enabled: false } },
    socialProviders:
      googleId && googleSecret
        ? { google: { clientId: googleId, clientSecret: googleSecret } }
        : {},
    rateLimit: { enabled: true, window: 60, max: 20 },
    plugins: [
      emailOTP({
        expiresIn: 300,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          const apiKey = required(env, 'RESEND_API_KEY');
          const from = required(env, 'EMAIL_FROM');
          let response: Response;
          try {
            response = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              redirect: 'error',
              signal: AbortSignal.timeout(10000),
              headers: {
                Authorization: 'Bearer ' + apiKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from,
                to: [email],
                subject: 'TechConnect verification code',
                text:
                  'Your TechConnect code is ' +
                  otp +
                  '. It expires in 5 minutes. Request: ' +
                  type,
              }),
            });
          } catch {
            throw new IdentityError(
              'unavailable',
              'Email delivery unavailable',
            );
          }
          if (!response.ok)
            throw new IdentityError(
              'unavailable',
              'Email delivery unavailable',
            );
        },
      }),
      passkey({
        rpID: env.PASSKEY_RP_ID || new URL(appOrigin).hostname,
        rpName: env.PASSKEY_RP_NAME || 'TechConnect',
        origin: env.PASSKEY_ORIGIN ? origin(env.PASSKEY_ORIGIN) : appOrigin,
      }),
    ],
  });
  return {
    service,
    marketplace,
    classroom,
    community,
    safety,
    policy,
    allowedOrigins,
    authHandler: (request: Request) => auth.handler(request),
    async sessionActor(headers: Headers) {
      const session = await auth.api.getSession({ headers });
      return service.actorFor(
        session
          ? {
              userId: session.user.id,
              emailVerified: session.user.emailVerified,
            }
          : null,
      );
    },
    close: () => {
      clearInterval(retryTimer);
      return client.end();
    },
  };
}
export type IdentityRuntime = ReturnType<typeof createIdentityRuntime>;
