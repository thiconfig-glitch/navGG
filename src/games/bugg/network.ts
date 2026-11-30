import { joinRoom, type Room } from 'trystero';
import type { WeaponId } from './weapons';

export type PlayerNetState = {
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  weapon: WeaponId;
  hp: number;
  kills: number;
  deaths: number;
};

export type ShotNetEvent = {
  fromName: string;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  weapon: WeaponId;
};

export type HitNetEvent = {
  targetId: string;
  attackerId: string;
  attackerName: string;
  damage: number;
  headshot: boolean;
  weapon: WeaponId;
};

export class BugGNetwork {
  private room: Room | null = null;
  private sendStateFn: ((data: PlayerNetState) => void) | null = null;
  private sendShotFn: ((data: ShotNetEvent) => void) | null = null;
  private sendHitFn: ((data: HitNetEvent) => void) | null = null;

  connect(
    roomCode: string,
    callbacks: {
      onPeerJoin: (peerId: string) => void;
      onPeerLeave: (peerId: string) => void;
      onState: (peerId: string, state: PlayerNetState) => void;
      onShot: (peerId: string, shot: ShotNetEvent) => void;
      onHit: (hit: HitNetEvent) => void;
    }
  ) {
    this.disconnect();
    const cleanCode = roomCode.trim().toUpperCase() || 'BUGG-ARENA';
    this.room = joinRoom({ appId: 'navgame-bugg-fps-v1' }, cleanCode);

    const stateAction = this.room.makeAction<PlayerNetState>('state');
    const shotAction = this.room.makeAction<ShotNetEvent>('shot');
    const hitAction = this.room.makeAction<HitNetEvent>('hit');

    this.sendStateFn = (data) => {
      void stateAction.send(data);
    };
    this.sendShotFn = (data) => {
      void shotAction.send(data);
    };
    this.sendHitFn = (data) => {
      void hitAction.send(data);
    };

    this.room.onPeerJoin(({ peerId }) => callbacks.onPeerJoin(peerId));
    this.room.onPeerLeave(({ peerId }) => callbacks.onPeerLeave(peerId));

    stateAction.onMessage((data, ctx) => callbacks.onState(ctx.peerId, data));
    shotAction.onMessage((data, ctx) => callbacks.onShot(ctx.peerId, data));
    hitAction.onMessage((data) => callbacks.onHit(data));
  }

  broadcastState(state: PlayerNetState) {
    this.sendStateFn?.(state);
  }

  broadcastShot(shot: ShotNetEvent) {
    this.sendShotFn?.(shot);
  }

  broadcastHit(hit: HitNetEvent) {
    this.sendHitFn?.(hit);
  }

  disconnect() {
    if (this.room) {
      void this.room.leave();
      this.room = null;
    }
    this.sendStateFn = null;
    this.sendShotFn = null;
    this.sendHitFn = null;
  }
}
