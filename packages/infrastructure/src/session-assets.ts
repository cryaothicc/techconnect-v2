import type { SessionAssetGateway } from '@techconnect/application';
import { detectProofType, type PrivateProofStorage } from './proof-storage';

export class SessionAssets implements SessionAssetGateway {
  constructor(private readonly storage: PrivateProofStorage) {}
  store(bytes: Uint8Array) {
    detectProofType(bytes);
    return this.storage.store(bytes);
  }
  remove(key: string) {
    return this.storage.remove(key);
  }
  sign(key: string, filename = 'session-asset') {
    const safe =
      filename.replace(/[^\p{L}\p{N}._-]/gu, '_').slice(0, 100) ||
      'session-asset';
    return this.storage.sign(key, safe);
  }
}
