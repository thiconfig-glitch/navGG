import * as THREE from 'three';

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
}

function makeGridTexture(base: string, line: string, repeat: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle noise speckles
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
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

  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Diagonal brace
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(240, 240);
  ctx.stroke();

  // Hazard accent stripe
  ctx.fillStyle = stripe;
  ctx.fillRect(18, 18, 64, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTacticalArena(scene: THREE.Scene): ArenaMapData {
  const colliders: BoxCollider[] = [];
  const wallMeshes: THREE.Object3D[] = [];

  // Atmosphere & Sky
  scene.background = new THREE.Color(0x0d1320);
  scene.fog = new THREE.FogExp2(0x0d1320, 0.011);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xa5c9ff, 0x2a241e, 0.72);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1dc, 1.85);
  sun.position.set(28, 42, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 120;
  const d = 42;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // Accent tactical lights (A site orange, B site cyan)
  const siteALight = new THREE.PointLight(0xff6b2c, 18, 24);
  siteALight.position.set(-18, 5, -14);
  scene.add(siteALight);

  const siteBLight = new THREE.PointLight(0x22d3ee, 18, 24);
  siteBLight.position.set(18, 5, 14);
  scene.add(siteBLight);

  // Ground
  const floorTex = makeGridTexture('#232934', '#313a49', 26);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.85,
    metalness: 0.1,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  wallMeshes.push(floor);

  const wallTex = makeGridTexture('#363d4a', '#242933', 6);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.78,
    metalness: 0.12,
  });

  const crateOrangeMat = new THREE.MeshStandardMaterial({
    map: makeCrateTexture('#7c5234', '#ff5a1f'),
    roughness: 0.72,
    metalness: 0.15,
  });

  const crateMetalMat = new THREE.MeshStandardMaterial({
    map: makeCrateTexture('#334155', '#38bdf8'),
    roughness: 0.45,
    metalness: 0.55,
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
    scene.add(mesh);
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

  // Perimeter Walls
  addBox(0, 3.5, -36, 74, 7, 2, wallMat);
  addBox(0, 3.5, 36, 74, 7, 2, wallMat);
  addBox(-36, 3.5, 0, 2, 7, 74, wallMat);
  addBox(36, 3.5, 0, 2, 7, 74, wallMat);

  // Mid Tactical Structures (CS-style mid double doors / pillars)
  addBox(-4.5, 2.5, 0, 3, 5, 10, wallMat);
  addBox(4.5, 2.5, 0, 3, 5, 10, wallMat);
  addBox(0, 1.1, 0, 2.2, 2.2, 2.2, crateOrangeMat);

  // Site A (North-West)
  addBox(-18, 1.3, -16, 2.6, 2.6, 2.6, crateOrangeMat);
  addBox(-20.8, 1.3, -16, 2.6, 2.6, 2.6, crateOrangeMat);
  addBox(-19.4, 3.9, -16, 2.4, 2.6, 2.4, crateOrangeMat);
  addBox(-14, 2.2, -24, 10, 4.4, 2, wallMat);
  addBox(-25, 1.2, -9, 3, 2.4, 3, crateMetalMat);

  // Site B (South-East)
  addBox(18, 1.3, 16, 2.6, 2.6, 2.6, crateMetalMat);
  addBox(20.8, 1.3, 16, 2.6, 2.6, 2.6, crateMetalMat);
  addBox(19.4, 3.9, 16, 2.4, 2.6, 2.4, crateMetalMat);
  addBox(14, 2.2, 24, 10, 4.4, 2, wallMat);
  addBox(25, 1.2, 9, 3, 2.4, 3, crateOrangeMat);

  // Long Lanes & Sniper Cover
  addBox(-18, 2.5, 14, 8, 5, 2.2, wallMat);
  addBox(18, 2.5, -14, 8, 5, 2.2, wallMat);
  addBox(-12, 1.0, 20, 2.4, 2.0, 2.4, crateOrangeMat);
  addBox(12, 1.0, -20, 2.4, 2.0, 2.4, crateMetalMat);

  // Elevated Sniper Platform (Center-North)
  addBox(0, 1.0, -24, 12, 2.0, 6, wallMat);
  addBox(-7.5, 0.5, -24, 3, 1.0, 4, crateMetalMat);

  const spawnPoints = [
    new THREE.Vector3(-28, 1.7, 26),
    new THREE.Vector3(28, 1.7, -26),
    new THREE.Vector3(-28, 1.7, -26),
    new THREE.Vector3(28, 1.7, 26),
    new THREE.Vector3(0, 1.7, 28),
    new THREE.Vector3(0, 3.7, -24),
  ];

  return { colliders, wallMeshes, spawnPoints };
}
