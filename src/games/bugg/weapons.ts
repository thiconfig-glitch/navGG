import * as THREE from 'three';

export type WeaponId = 'ak47' | 'awp' | 'deagle';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  slot: 1 | 2 | 3;
  damage: number;
  headshotMult: number;
  fireRateMs: number;
  automatic: boolean;
  magSize: number;
  reserveMax: number;
  reloadMs: number;
  baseSpread: number;
  moveSpread: number;
  recoilKick: number;
  adsFov: number;
  isSniper: boolean;
  tracerColor: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  ak47: {
    id: 'ak47',
    name: 'AK-47 Tactical',
    slot: 1,
    damage: 34,
    headshotMult: 2.5,
    fireRateMs: 105,
    automatic: true,
    magSize: 30,
    reserveMax: 120,
    reloadMs: 1650,
    baseSpread: 0.008,
    moveSpread: 0.028,
    recoilKick: 0.032,
    adsFov: 56,
    isSniper: false,
    tracerColor: 0xffb347,
  },
  awp: {
    id: 'awp',
    name: 'AWP Magnum',
    slot: 2,
    damage: 95,
    headshotMult: 2.0,
    fireRateMs: 1150,
    automatic: false,
    magSize: 5,
    reserveMax: 25,
    reloadMs: 2200,
    baseSpread: 0.0008,
    moveSpread: 0.055,
    recoilKick: 0.085,
    adsFov: 22,
    isSniper: true,
    tracerColor: 0x38bdf8,
  },
  deagle: {
    id: 'deagle',
    name: 'Desert Eagle',
    slot: 3,
    damage: 52,
    headshotMult: 2.3,
    fireRateMs: 260,
    automatic: false,
    magSize: 7,
    reserveMax: 42,
    reloadMs: 1350,
    baseSpread: 0.006,
    moveSpread: 0.022,
    recoilKick: 0.055,
    adsFov: 62,
    isSniper: false,
    tracerColor: 0xfde047,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['ak47', 'awp', 'deagle'];

export function createWeaponViewModel(id: WeaponId): {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
} {
  const group = new THREE.Group();
  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x262b35,
    metalness: 0.78,
    roughness: 0.32,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    metalness: 0.25,
    roughness: 0.7,
  });

  const muzzlePoint = new THREE.Object3D();

  if (id === 'ak47') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x7c3f1d,
      metalness: 0.1,
      roughness: 0.65,
    });
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.44), gunMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.38);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.22), woodMat);
    handguard.position.set(0, -0.005, -0.25);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.24), woodMat);
    stock.position.set(0, -0.02, 0.32);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.085), darkPolymer);
    mag.position.set(0, -0.14, -0.06);
    mag.rotation.x = 0.25;

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.065), darkPolymer);
    grip.position.set(0, -0.1, 0.12);
    grip.rotation.x = -0.22;

    muzzlePoint.position.set(0, 0.02, -0.58);
    group.add(receiver, barrel, handguard, stock, mag, grip, muzzlePoint);
  } else if (id === 'awp') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x364d36,
      metalness: 0.2,
      roughness: 0.55,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.52), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.55, 12), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.48);

    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 14), darkPolymer);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.095, -0.04);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.9, roughness: 0.1 })
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.095, -0.18);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), darkPolymer);
    mag.position.set(0, -0.09, -0.05);

    muzzlePoint.position.set(0, 0.025, -0.77);
    group.add(chassis, barrel, scopeTube, scopeLens, mag, muzzlePoint);
  } else {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.18,
    });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.27), chromeMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.22), darkPolymer);
    frame.position.set(0, -0.045, 0.02);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.07), darkPolymer);
    grip.position.set(0, -0.11, 0.08);
    grip.rotation.x = -0.22;

    muzzlePoint.position.set(0, 0.01, -0.16);
    group.add(slide, frame, grip, muzzlePoint);
  }

  return { group, muzzlePoint };
}
