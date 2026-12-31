import {
  certificateIssueInput,
  reportCreateInput,
  reportResolveInput,
  type SafetyService,
  tipDecisionInput,
  tipMethodFieldsInput,
  tipRecordFieldsInput,
} from '@techconnect/application';
import { type Actor, authorize, IdentityError } from '@techconnect/domain';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { validator } from 'hono/validator';
import { z } from 'zod';
import type { IdentityHttpRuntime } from './identity-routes';

type Variables = {
  runtime: IdentityHttpRuntime;
  actor: Actor;
  correlationId: string;
};

const invalid = {
  type: 'about:blank',
  title: 'Invalid request',
  status: 400,
} as const;

function uuidParam(value: string) {
  if (!z.uuid().safeParse(value).success)
    throw new IdentityError('invalid', 'Invalid identifier');
  return value;
}

function userParam(value: string) {
  const parsed = z.string().trim().min(1).max(128).safeParse(value);
  if (!parsed.success) throw new IdentityError('invalid', 'Invalid user');
  return parsed.data;
}

function service(runtime: IdentityHttpRuntime): SafetyService {
  if (!runtime.safety)
    throw new IdentityError('unavailable', 'Safety service unavailable');
  return runtime.safety;
}

export function safetyRoutes(getRuntime: () => IdentityHttpRuntime | null) {
  return new Hono<{ Variables: Variables }>()
    .use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Safety service unavailable');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
        const origin = c.req.header('Origin');
        if (!origin || !runtime.allowedOrigins.includes(origin))
          throw new IdentityError('forbidden', 'Access denied');
      }
      c.set('runtime', runtime);
      c.set('actor', authorize(await runtime.sessionActor(c.req.raw.headers)));
      c.set('correlationId', crypto.randomUUID());
      await next();
    })
    .get('/sponsorship', (c) =>
      c.json(service(c.get('runtime')).getSponsorship(c.get('actor'))),
    )
    .get('/sponsorship/qr', async (c) =>
      c.json(await service(c.get('runtime')).signPlatformQr(c.get('actor'))),
    )
    .get('/tips/methods/:tutorId', async (c) =>
      c.json(
        await service(c.get('runtime')).listTipMethods(
          c.get('actor'),
          userParam(c.req.param('tutorId')),
        ),
      ),
    )
    .post(
      '/tips/methods',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (v, c) => {
        const form = z
          .strictObject({
            provider: z.string(),
            displayLabel: z.string(),
            accountIdentifier: z.string().optional(),
            isPrimary: z.string().optional(),
            qr: z
              .instanceof(File)
              .refine((f) => f.size > 0 && f.size <= 5 * 1024 * 1024)
              .optional(),
          })
          .safeParse(v);
        if (!form.success) return c.json(invalid, 400);
        const parsed = tipMethodFieldsInput.safeParse({
          provider: form.data.provider,
          displayLabel: form.data.displayLabel,
          ...(form.data.accountIdentifier !== undefined
            ? { accountIdentifier: form.data.accountIdentifier }
            : {}),
          isPrimary: form.data.isPrimary === 'true',
        });
        if (!parsed.success) return c.json(invalid, 400);
        return {
          ...parsed.data,
          ...(form.data.qr ? { qr: form.data.qr } : {}),
        };
      }),
      async (c) => {
        const data = c.req.valid('form');
        return c.json(
          await service(c.get('runtime')).addTipMethod(
            c.get('actor'),
            {
              provider: data.provider,
              displayLabel: data.displayLabel,
              accountIdentifier: data.accountIdentifier,
              isPrimary: data.isPrimary,
              qrBytes: data.qr
                ? new Uint8Array(await data.qr.arrayBuffer())
                : null,
            },
            c.get('correlationId'),
          ),
          201,
        );
      },
    )
    .delete('/tips/methods/:id', async (c) => {
      await service(c.get('runtime')).removeTipMethod(
        c.get('actor'),
        uuidParam(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .post('/tips/methods/:tutorId/:methodId/qr', async (c) =>
      c.json(
        await service(c.get('runtime')).signTipQr(
          c.get('actor'),
          userParam(c.req.param('tutorId')),
          uuidParam(c.req.param('methodId')),
        ),
      ),
    )
    .post(
      '/tips',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (v, c) => {
        const form = z
          .strictObject({
            payload: z.string().max(10000),
            proof: z
              .instanceof(File)
              .refine((f) => f.size > 0 && f.size <= 5 * 1024 * 1024)
              .optional(),
          })
          .safeParse(v);
        if (!form.success) return c.json(invalid, 400);
        let raw: unknown;
        try {
          raw = JSON.parse(form.data.payload);
        } catch {
          return c.json(invalid, 400);
        }
        const parsed = tipRecordFieldsInput.safeParse(raw);
        if (!parsed.success) return c.json(invalid, 400);
        return {
          payload: parsed.data,
          ...(form.data.proof ? { proof: form.data.proof } : {}),
        };
      }),
      async (c) => {
        const { payload, proof } = c.req.valid('form');
        return c.json(
          await service(c.get('runtime')).recordTip(
            c.get('actor'),
            {
              tutorId: payload.tutorId,
              sessionId: payload.sessionId,
              tipMethodId: payload.tipMethodId,
              isAnonymous: payload.isAnonymous,
              amount: payload.amount,
              referenceCode: payload.referenceCode,
              proofBytes: proof
                ? new Uint8Array(await proof.arrayBuffer())
                : null,
            },
            c.get('correlationId'),
          ),
          201,
        );
      },
    )
    .get('/tips/received', async (c) =>
      c.json(await service(c.get('runtime')).listReceivedTips(c.get('actor'))),
    )
    .get('/tips/sent', async (c) =>
      c.json(await service(c.get('runtime')).listSentTips(c.get('actor'))),
    )
    .post(
      '/tips/:id/decision',
      validator('json', (v, c) => {
        const p = tipDecisionInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).decideTip(
            c.get('actor'),
            uuidParam(c.req.param('id')),
            c.req.valid('json').decision,
            c.get('correlationId'),
          ),
        ),
    )
    .get('/tips/:id/proof', async (c) =>
      c.json(
        await service(c.get('runtime')).signTipProof(
          c.get('actor'),
          uuidParam(c.req.param('id')),
        ),
      ),
    )
    .get('/certificates', async (c) =>
      c.json(await service(c.get('runtime')).listCertificates(c.get('actor'))),
    )
    .post(
      '/certificates',
      validator('json', (v, c) => {
        const p = certificateIssueInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).issueCertificate(
            c.get('actor'),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
          201,
        ),
    )
    .get('/certificates/:id/download', async (c) =>
      c.json(
        await service(c.get('runtime')).downloadCertificate(
          c.get('actor'),
          uuidParam(c.req.param('id')),
        ),
      ),
    )
    .get('/certificates/verify/:code', async (c) =>
      c.json(
        await service(c.get('runtime')).verifyCertificate(c.req.param('code')),
      ),
    )
    .post('/admin/certificates/:id/revoke', async (c) => {
      await service(c.get('runtime')).revokeCertificate(
        c.get('actor'),
        uuidParam(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .post(
      '/reports',
      validator('json', (v, c) => {
        const p = reportCreateInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).createReport(
            c.get('actor'),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
          201,
        ),
    )
    .get('/strikes/me', async (c) =>
      c.json(await service(c.get('runtime')).ownStrikes(c.get('actor'))),
    )
    .get('/admin/reports', async (c) =>
      c.json(await service(c.get('runtime')).listReports(c.get('actor'))),
    )
    .post(
      '/admin/reports/:id/resolve',
      validator('json', (v, c) => {
        const p = reportResolveInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).resolveReport(
            c.get('actor'),
            uuidParam(c.req.param('id')),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
        ),
    )
    .get('/admin/analytics', async (c) =>
      c.json(await service(c.get('runtime')).analytics(c.get('actor'))),
    )
    .get('/admin/sessions', async (c) =>
      c.json(
        await service(c.get('runtime')).listSessionHistory(c.get('actor')),
      ),
    );
}
