import { describe, expect, test } from 'bun:test';
import { detectProofType } from './proof-storage';
import { StudentIdCrypto } from './student-id-crypto';

describe('student ID protection', () => {
  test('uses randomized authenticated encryption and a stable keyed hash', async () => {
    const crypto = new StudentIdCrypto(
      Buffer.alloc(32, 1),
      Buffer.alloc(32, 2),
    );
    const first = await crypto.protect('ABC-123');
    const second = await crypto.protect('ABC-123');
    expect(first.encryptedId).not.toContain('ABC-123');
    expect(first.encryptedId).not.toBe(second.encryptedId);
    expect(first.idHash).toBe(second.idHash);
    expect(await crypto.reveal(first.encryptedId)).toBe('ABC-123');
    await expect(crypto.reveal(first.encryptedId + 'x')).rejects.toThrow();
  });
  test('rejects weak or reused keys', () => {
    expect(
      () => new StudentIdCrypto(Buffer.alloc(16), Buffer.alloc(32)),
    ).toThrow();
    expect(
      () => new StudentIdCrypto(Buffer.alloc(32, 1), Buffer.alloc(32, 1)),
    ).toThrow();
  });
});

describe('proof signatures', () => {
  test('identifies only allowed file signatures and enforces size', () => {
    expect(
      detectProofType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
    ).toBe('application/pdf');
    expect(detectProofType(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(
      'image/jpeg',
    );
    expect(
      detectProofType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe('image/png');
    expect(() => detectProofType(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() =>
      detectProofType(new Uint8Array(5 * 1024 * 1024 + 1)),
    ).toThrow();
  });
});
