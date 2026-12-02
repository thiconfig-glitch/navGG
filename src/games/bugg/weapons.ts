import * as THREE from 'three';
import { loadGlbAsset, normalizeWeaponModel } from './glbLoader';

export type WeaponId = 'ak47' | 'awp' | 'deagle';
export type WeaponSkinId = 'default' | 'neon' | 'gold' | 'crimson' | 'arctic';

export interface WeaponSkinSpec {
  id: WeaponSkinId;
  name: string;
  primary: number;
  secondary: number;
  emissive: number;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
}

export const WEAPON_SKINS: Record<WeaponSkinId, WeaponSkinSpec> = {
  default: {
    id: 'default',
    name: 'Tactical Matte',
    primary: 0x262b35,
    secondary: 0x7c3f1d,
    emissive: 0x000000,
    emissiveIntensity: 0,
    metalness: 0.78,
    roughness: 0.32,
  },
  neon: {
    id: 'neon',
    name: 'Cyber Neon',
    primary: 0x111827,
    secondary: 0x06b6d4,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.85,
    metalness: 0.85,
    roughness: 0.2,
  },
  gold: {
    id: 'gold',
    name: 'Gold Ops',
    primary: 0xf59e0b,
    secondary: 0x1e293b,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.2,
    metalness: 0.96,
    roughness: 0.14,
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Blood',
    primary: 0x991b1b,
    secondary: 0x18181b,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.25,
  },
  arctic: {
    id: 'arctic',
    name: 'Arctic Frost',
    primary: 0xe2e8f0,
    secondary: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
    metalness: 0.55,
    roughness: 0.28,
  },
};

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

function addTacticalArms(group: THREE.Group, isPistol: boolean) {
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.1,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.7,
    metalness: 0.2,
  });

  // Right trigger hand & forearm
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.34), sleeveMat);
  rightArm.position.set(0.06, -0.17, 0.27);
  rightArm.rotation.set(0.18, -0.22, 0);

  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.11), gloveMat);
  rightGlove.position.set(0.01, -0.1, 0.12);

  group.add(rightArm, rightGlove);

  if (!isPistol) {
    // Left support hand & forearm
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), sleeveMat);
    leftArm.position.set(-0.16, -0.14, 0.02);
    leftArm.rotation.set(0.12, 0.45, 0);

    const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.11), gloveMat);
    leftGlove.position.set(-0.02, -0.05, -0.18);

    group.add(leftArm, leftGlove);
  }
}

export function createWeaponViewModel(
  id: WeaponId,
  skinId: WeaponSkinId = 'default'
): {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
} {
  const skin = WEAPON_SKINS[skinId];
  const group = new THREE.Group();

  const primaryMat = new THREE.MeshStandardMaterial({
    color: skin.primary,
    metalness: skin.metalness,
    roughness: skin.roughness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.secondary,
    emissive: skin.emissive,
    emissiveIntensity: skin.emissiveIntensity,
    metalness: 0.35,
    roughness: 0.45,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    metalness: 0.25,
    roughness: 0.7,
  });

  const muzzlePoint = new THREE.Object3D();
  const gunBodyGroup = new THREE.Group();
  group.add(gunBodyGroup);

  if (id === 'ak47') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.44), primaryMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 10), primaryMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.38);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.22), accentMat);
    handguard.position.set(0, -0.005, -0.25);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.24), accentMat);
    stock.position.set(0, -0.02, 0.32);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.085), darkPolymer);
    mag.position.set(0, -0.14, -0.06);
    mag.rotation.x = 0.25;

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.065), darkPolymer);
    grip.position.set(0, -0.1, 0.12);
    grip.rotation.x = -0.22;

    muzzlePoint.position.set(0, 0.02, -0.58);
    gunBodyGroup.add(receiver, barrel, handguard, stock, mag, grip);
    group.add(muzzlePoint);
    addTacticalArms(group, false);

    void loadGlbAsset('./models/ak47.glb').then((raw) => {
      const normalized = normalizeWeaponModel(raw, 0.85);
      if (skinId !== 'default') {
        normalized.traverse((obj) => {
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m && m.color) {
            m.color.lerp(new THREE.Color(skin.primary), 0.35);
            m.emissive = new THREE.Color(skin.emissive);
            m.emissiveIntensity = skin.emissiveIntensity * 0.25;
          }
        });
      }
      gunBodyGroup.clear();
      gunBodyGroup.add(normalized);
    }).catch(() => {});
  } else if (id === 'awp') {
    const bodyMat = skinId === 'default'
      ? new THREE.MeshStandardMaterial({ color: 0x364d36, metalness: 0.25, roughness: 0.52 })
      : accentMat;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.52), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.55, 12), primaryMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.48);

    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 14), darkPolymer);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.095, -0.04);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.04, 14),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.4,
        metalness: 0.9,
        roughness: 0.1,
      })
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.095, -0.18);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), darkPolymer);
    mag.position.set(0, -0.09, -0.05);

    muzzlePoint.position.set(0, 0.025, -0.77);
    gunBodyGroup.add(chassis, barrel, scopeTube, scopeLens, mag);
    group.add(muzzlePoint);
    addTacticalArms(group, false);

    void loadGlbAsset('./models/awp.glb').then((raw) => {
      const normalized = normalizeWeaponModel(raw, 1.08);
      if (skinId !== 'default') {
        normalized.traverse((obj) => {
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m && m.color) {
            m.color.lerp(new THREE.Color(skin.primary), 0.35);
            m.emissive = new THREE.Color(skin.emissive);
            m.emissiveIntensity = skin.emissiveIntensity * 0.25;
          }
        });
      }
      gunBodyGroup.clear();
      gunBodyGroup.add(normalized);
    }).catch(() => {});
  } else {
    const slideMat = skinId === 'default'
      ? new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.18 })
      : primaryMat;

    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.27), slideMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.22), accentMat);
    frame.position.set(0, -0.045, 0.02);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.07), darkPolymer);
    grip.position.set(0, -0.11, 0.08);
    grip.rotation.x = -0.22;

    muzzlePoint.position.set(0, 0.01, -0.16);
    gunBodyGroup.add(slide, frame, grip);
    group.add(muzzlePoint);
    addTacticalArms(group, true);
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.07, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  return { group, muzzlePoint, muzzleFlash };
}
