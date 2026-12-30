import { randomUUID } from 'node:crypto';
import type { ProofGateway } from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';

export type ProofType = 'application/pdf' | 'image/jpeg' | 'image/png';
export function detectProofType(bytes: Uint8Array): ProofType {
  if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024)
    throw new IdentityError('invalid', 'Invalid proof');
  const starts = (signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return 'image/png';
  throw new IdentityError('invalid', 'Invalid proof type');
}

export class PrivateProofStorage implements ProofGateway {
  constructor(
    private readonly config: {
      url: string;
      serviceKey: string;
      bucket: string;
      scanUrl: string;
      scanToken: string;
    },
    private readonly fetcher: (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => Promise<Response> = fetch,
  ) {}

  private get base() {
    return this.config.url.replace(/\/$/, '') + '/storage/v1';
  }
  private get headers() {
    return {
      apikey: this.config.serviceKey,
      Authorization: 'Bearer ' + this.config.serviceKey,
    };
  }
  private get bucket() {
    return encodeURIComponent(this.config.bucket);
  }
  private object(key: string) {
    if (!/^[a-f0-9-]{36}\.(pdf|jpg|png)$/.test(key))
      throw new Error('Invalid stored object key');
    return this.bucket + '/' + key;
  }
  private async request(url: string, init: RequestInit) {
    try {
      const response = await this.fetcher(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Request failed');
      return response;
    } catch {
      throw new IdentityError(
        'unavailable',
        'Private proof service unavailable',
      );
    }
  }

  async store(bytes: Uint8Array) {
    let scanner: URL;
    try {
      scanner = new URL(this.config.scanUrl);
    } catch {
      throw new IdentityError(
        'unavailable',
        'Private proof service unavailable',
      );
    }
    if (
      scanner.protocol !== 'https:' ||
      scanner.username ||
      scanner.password ||
      !this.config.scanToken ||
      !this.config.serviceKey ||
      !this.config.bucket ||
      !this.config.url
    )
      throw new IdentityError(
        'unavailable',
        'Private proof service unavailable',
      );
    const type = detectProofType(bytes);
    const scan = await this.request(this.config.scanUrl, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + this.config.scanToken,
        'Content-Type': type,
      },
      body: new Blob([new Uint8Array(bytes)]),
    });
    const result = (await scan.json().catch(() => null)) as {
      status?: string;
    } | null;
    if (result?.status !== 'clean')
      throw new IdentityError('invalid', 'Proof did not pass scanning');
    const bucket = await this.request(this.base + '/bucket/' + this.bucket, {
      headers: this.headers,
    });
    const info = (await bucket.json()) as { public?: boolean };
    if (info.public !== false)
      throw new IdentityError('unavailable', 'Private proof bucket required');
    const extension =
      type === 'application/pdf'
        ? 'pdf'
        : type === 'image/jpeg'
          ? 'jpg'
          : 'png';
    const key = randomUUID() + '.' + extension;
    await this.request(this.base + '/object/' + this.object(key), {
      method: 'POST',
      headers: { ...this.headers, 'Content-Type': type, 'x-upsert': 'false' },
      body: new Blob([new Uint8Array(bytes)]),
    });
    return key;
  }

  async remove(key: string) {
    this.object(key);
    await this.request(this.base + '/object/' + this.bucket, {
      method: 'DELETE',
      headers: { ...this.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [key] }),
    });
  }

  async sign(key: string, downloadName = 'verification-proof') {
    const response = await this.request(
      this.base + '/object/sign/' + this.object(key),
      {
        method: 'POST',
        headers: { ...this.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 60 }),
      },
    );
    const data = (await response.json()) as {
      signedURL?: string;
      signedUrl?: string;
    };
    const path = data.signedURL ?? data.signedUrl;
    if (!path?.startsWith('/object/sign/'))
      throw new IdentityError('unavailable', 'Invalid signed URL');
    const url = new URL(this.base + path);
    url.searchParams.set('download', downloadName);
    return url.toString();
  }
}
