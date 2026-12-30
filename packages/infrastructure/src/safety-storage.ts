import type { SafetyStorageGateway } from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';
import { detectProofType, type PrivateProofStorage } from './proof-storage';

export class SafetyMediaStorage implements SafetyStorageGateway {
  constructor(
    private readonly storage: PrivateProofStorage,
    private readonly allowedTypes: readonly (
      | 'application/pdf'
      | 'image/jpeg'
      | 'image/png'
    )[],
  ) {}

  store(bytes: Uint8Array) {
    const type = detectProofType(bytes);
    if (!this.allowedTypes.includes(type))
      throw new IdentityError('invalid', 'Unsupported file type');
    return this.storage.store(bytes);
  }

  remove(key: string) {
    return this.storage.remove(key);
  }

  sign(key: string, filename: string) {
    const safe =
      filename.replace(/[^\p{L}\p{N}._-]/gu, '_').slice(0, 120) || 'download';
    return this.storage.sign(key, safe);
  }
}
