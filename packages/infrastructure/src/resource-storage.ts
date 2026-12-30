import type { ResourceStorageGateway } from '@techconnect/application';
import { detectProofType, type PrivateProofStorage } from './proof-storage';

export class ResourceStorage implements ResourceStorageGateway {
  constructor(private readonly storage: PrivateProofStorage) {}
  store(bytes: Uint8Array) {
    detectProofType(bytes);
    return this.storage.store(bytes);
  }
  remove(key: string) {
    return this.storage.remove(key);
  }
  sign(key: string, filename: string) {
    const safe =
      filename.replace(/[^\p{L}\p{N}._-]/gu, '_').slice(0, 120) || 'resource';
    return this.storage.sign(key, safe);
  }
}
