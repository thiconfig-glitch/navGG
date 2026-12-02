import * as THREE from 'three';
import { makePbrBumpMap } from './graphics';
import { loadGlbAsset } from './glbLoader';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface ArenaMapData {
  colliders: BoxCollider[];
  wallMeshes: THREE.Object3D[];
  spawnPoints: THREE.Vector3[];
  rootGroup?: THREE.Group;
  isMeshMap?: boolean;
}

export interface BulletDecal {
  mesh: THREE.Mesh;
  expiresAt: number;
}

function makeGridTexture(base: string, line: string, repeat: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrateTexture(bg: string, stripe: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(240, 240);
  ctx.stroke();

  ctx.fillStyle = stripe;
  ctx.fillRect(18, 18, 68, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function spawnBulletDecal(
  scene: THREE.Scene,
  point: THREE.Vector3,
  normal: THREE.Vector3,
  decals: BulletDecal[]
) {
  const decal = new THREE.Mesh(
    new THREE.CircleGeometry(0.065, 8),
    new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  decal.position.copy(point).addScaledVector(normal, 0.012);
  decal.lookAt(point.clone().add(normal));
  scene.add(decal);
  decals.push({ mesh: decal, expiresAt: performance.now() + 14000 });
  if (decals.length > 55) {
    const oldest = decals.shift();
    if (oldest) {
      scene.remove(oldest.mesh);
      oldest.mesh.geometry.dispose();
    }
  }
}

const _raycaster = new THREE.Raycaster();
const _down = new THREE.Vector3(0, -1, 0);
const _wallDirs = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
});

/**
 * Colisão universal por Raycast para mapas .glb (rampas, escadas, caixas e paredes).
 */
export function resolveMeshCollisions(
  pos: THREE.Vector3,
  radius: number,
  wallMeshes: THREE.Object3D[]
): { grounded: boolean; groundY: number } {
  let grounded = false;
  let groundY = -999;

  // 1. Raycast para baixo (chão / rampa / caixa)
  const originDown = new THREE.Vector3(pos.x, pos.y - 0.35, pos.z);
  _raycaster.set(originDown, _down);
  _raycaster.far = 3.2;
  const downHits = _raycaster.intersectObjects(wallMeshes, false);
  if (downHits.length > 0) {
    groundY = downHits[0].point.y;
    const targetEyeY = groundY + 1.65;
    if (pos.y <= targetEyeY + 0.15) {
      pos.y = targetEyeY;
      grounded = true;
    }
  }

  // 2. Raycast horizontal em 8 direções (na altura do tronco)
  const chestOrigin = new THREE.Vector3(pos.x, pos.y - 0.75, pos.z);
  _raycaster.far = radius;
  for (const dir of _wallDirs) {
    _raycaster.set(chestOrigin, dir);
    const hits = _raycaster.intersectObjects(wallMeshes, false);
    if (hits.length > 0 && hits[0].distance < radius) {
      const push = radius - hits[0].distance;
      pos.x -= dir.x * push;
      pos.z -= dir.z * push;
    }
  }

  return { grounded, groundY };
}

/**
 * Carrega o mapa real Dust2 (.glb) com iluminação estilo CS2 e colisão de malha.
 */
export async function loadDust2Map(scene: THREE.Scene): Promise<ArenaMapData> {
  scene.fog = new THREE.FogExp2(0xd9c2a3, 0.0055);

  const hemi = new THREE.HemisphereLight(0xfff3e0, 0x4a3f35, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d4, 2.4);
  sun.position.set(35, 55, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 160;
  const d = 55;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const mapGroup = await loadGlbAsset('./models/dust2_a.webp.glb');

  // Auto-normaliza escala se o modelo estiver muito grande ou pequeno
  const rawBox = new THREE.Box3().setFromObject(mapGroup);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const maxHoriz = Math.max(rawSize.x, rawSize.z);
  if (maxHoriz > 160 || maxHoriz < 25) {
    const scale = 82 / Math.max(maxHoriz, 1);
    mapGroup.scale.setScalar(scale);
  }

  const box = new THREE.Box3().setFromObject(mapGroup);
  const center = new THREE.Vector3();
  box.getCenter(center);
  mapGroup.position.x -= center.x;
  mapGroup.position.z -= center.z;
  mapGroup.position.y -= box.min.y;

  scene.add(mapGroup);

  const wallMeshes: THREE.Object3D[] = [];
  mapGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      wallMeshes.push(obj);
    }
  });

  // Descobre pontos de spawn válidos sobre o piso real da Dust2
  const finalBox = new THREE.Box3().setFromObject(mapGroup);
  const spanX = (finalBox.max.x - finalBox.min.x) * 0.32;
  const spanZ = (finalBox.max.z - finalBox.min.z) * 0.32;
  const candidates = [
    [0, 0],
    [-spanX, spanZ],
    [spanX, -spanZ],
    [-spanX, -spanZ],
    [spanX, spanZ],
    [0, spanZ * 0.7],
    [0, -spanZ * 0.7],
  ];

  const spawnPoints: THREE.Vector3[] = [];
  const probeRay = new THREE.Raycaster();
  for (const [cx, cz] of candidates) {
    probeRay.set(new THREE.Vector3(cx, finalBox.max.y + 5, cz), _down);
    probeRay.far = 80;
    const hits = probeRay.intersectObjects(wallMeshes, false);
    if (hits.length > 0 && hits[0].point.y < finalBox.max.y - 1.5) {
      spawnPoints.push(new THREE.Vector3(cx, hits[0].point.y + 1.8, cz));
    }
  }

  if (spawnPoints.length === 0) {
    spawnPoints.push(new THREE.Vector3(0, finalBox.min.y + 4, 0));
  }

  return {
    colliders: [],
    wallMeshes,
    spawnPoints,
    rootGroup: mapGroup,
    isMeshMap: true,
  };
}

export function buildTacticalArena(scene: THREE.Scene): ArenaMapData {
  const colliders: BoxCollider[] = [];
  const wallMeshes: THREE.Object3D[] = [];
  const rootGroup = new THREE.Group();

  scene.fog = new THREE.FogExp2(0x101724, 0.0095);

  const hemi = new THREE.HemisphereLight(0xa5c9ff, 0x2a241e, 0.78);
  rootGroup.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe6cc, 2.1);
  sun.position.set(28, 42, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  rootGroup.add(sun);

  const floorBump = makePbrBumpMap(1, 24);
  const floorTex = makeGridTexture('#232934', '#313a49', 26);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: floorBump,
    bumpScale: 0.04,
    roughness: 0.82,
    metalness: 0.14,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  rootGroup.add(floor);
  wallMeshes.push(floor);

  const wallBump = makePbrBumpMap(1.2, 4);
  const wallMat = new THREE.MeshStandardMaterial({
    map: makeGridTexture('#363d4a', '#242933', 6),
    bumpMap: wallBump,
    bumpScale: 0.05,
    roughness: 0.72,
    metalness: 0.18,
  });

  const crateOrangeMat = new THREE.MeshStandardMaterial({
    map: makeCrateTexture('#7c5234', '#ff5a1f'),
    roughness: 0.68,
    metalness: 0.18,
  });

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    dSize: number,
    mat: THREE.Material
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, dSize), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    wallMeshes.push(mesh);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - dSize / 2,
      maxZ: z + dSize / 2,
    });
  };

  addBox(0, 3.5, -36, 74, 7, 2, wallMat);
  addBox(0, 3.5, 36, 74, 7, 2, wallMat);
  addBox(-36, 3.5, 0, 2, 7, 74, wallMat);
  addBox(36, 3.5, 0, 2, 7, 74, wallMat);
  addBox(0, 1.1, 0, 2.2, 2.2, 2.2, crateOrangeMat);

  scene.add(rootGroup);

  return {
    colliders,
    wallMeshes,
    spawnPoints: [
      new THREE.Vector3(-24, 1.7, 22),
      new THREE.Vector3(24, 1.7, -22),
      new THREE.Vector3(-24, 1.7, -22),
      new THREE.Vector3(24, 1.7, 22),
    ],
    rootGroup,
    isMeshMap: false,
  };
}
