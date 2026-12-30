import type { IVideoRoomGateway } from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';

export class LiveKitGateway implements IVideoRoomGateway {
  constructor(
    private readonly config: {
      url: string;
      key: string;
      secret: string;
      cloudRevocation: boolean;
    },
  ) {}
  private check() {
    if (!this.config.url || !this.config.key || !this.config.secret)
      throw new IdentityError('unavailable', 'Video unavailable');
    const url = new URL(this.config.url);
    if (url.protocol !== 'wss:' || url.username || url.password)
      throw new IdentityError('unavailable', 'Secure video URL required');
  }
  private client() {
    this.check();
    return new RoomServiceClient(
      this.config.url.replace(/^wss:/, 'https:'),
      this.config.key,
      this.config.secret,
    );
  }
  async issue(input: {
    room: string;
    identity: string;
    observer: boolean;
    ttlSeconds: number;
  }) {
    this.check();
    if (input.observer && !this.config.cloudRevocation)
      throw new IdentityError(
        'unavailable',
        'LiveKit Cloud token revocation is required for observers',
      );
    const token = new AccessToken(this.config.key, this.config.secret, {
      identity: input.identity,
      ttl: Math.min(input.ttlSeconds, 120),
    });
    token.addGrant({
      roomJoin: true,
      room: input.room,
      canPublish: !input.observer,
      canSubscribe: true,
      canPublishData: false,
    });
    return { token: await token.toJwt(), url: this.config.url };
  }
  async remove(room: string, identity: string) {
    await this.client().removeParticipant(room, identity, {
      revokeTokenTs: BigInt(Math.floor(Date.now() / 1000) + 1),
    });
  }
  async close(room: string) {
    await this.client().deleteRoom(room);
  }
}
