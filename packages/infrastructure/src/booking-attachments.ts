import type { AttachmentGateway } from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';
import { detectProofType, type PrivateProofStorage } from './proof-storage';

export class BookingAttachments implements AttachmentGateway {
  constructor(private readonly storage: PrivateProofStorage) {}
  async store(bytes: Uint8Array) {
    const type = detectProofType(bytes);
    if (type !== 'image/jpeg' && type !== 'image/png')
      throw new IdentityError('invalid', 'Screenshot must be JPEG or PNG');
    return this.storage.store(bytes);
  }
  remove(key: string) {
    return this.storage.remove(key);
  }
  sign(key: string) {
    return this.storage.sign(key);
  }
}
