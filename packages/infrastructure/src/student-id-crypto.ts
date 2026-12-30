import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { StudentIdProtector } from '@techconnect/application';

export class StudentIdCrypto implements StudentIdProtector {
  private readonly encryptionKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(encryptionKey: Uint8Array, hmacKey: Uint8Array) {
    this.encryptionKey = Buffer.from(encryptionKey);
    this.hmacKey = Buffer.from(hmacKey);
    if (
      this.encryptionKey.length !== 32 ||
      this.hmacKey.length < 32 ||
      (this.encryptionKey.length === this.hmacKey.length &&
        timingSafeEqual(this.encryptionKey, this.hmacKey))
    )
      throw new Error(
        'Independent encryption and HMAC keys of at least 256 bits are required',
      );
  }

  async protect(id: string) {
    const normalized = id.trim().toUpperCase();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const ciphertext = Buffer.concat([
      cipher.update(normalized, 'utf8'),
      cipher.final(),
    ]);
    const encryptedId = [
      'v1',
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
    const idHash = createHmac('sha256', this.hmacKey)
      .update('techconnect:student-id:v1\0')
      .update(normalized)
      .digest('hex');
    return { encryptedId, idHash };
  }

  async reveal(value: string) {
    const [version, ivText, tagText, ciphertextText, extra] = value.split('.');
    if (
      version !== 'v1' ||
      !ivText ||
      !tagText ||
      !ciphertextText ||
      extra !== undefined
    )
      throw new Error('Invalid protected value');
    const parts = [ivText, tagText, ciphertextText].map((part) => {
      const bytes = Buffer.from(part, 'base64url');
      if (bytes.toString('base64url') !== part)
        throw new Error('Invalid protected value');
      return bytes;
    });
    const [iv, tag, ciphertext] = parts;
    if (iv.length !== 12 || tag.length !== 16)
      throw new Error('Invalid protected value');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }
}
