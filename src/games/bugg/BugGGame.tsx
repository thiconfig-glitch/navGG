import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Bot, Copy, Check, Wifi, Crosshair } from 'lucide-react';
import {
  buildTacticalArena,
  loadDust2Map,
  resolveMeshCollisions,
  spawnBulletDecal,
  type ArenaMapData,
  type BoxCollider,
  type BulletDecal,
} from './map';
import { loadGlbAsset, normalizeCharacterModel } from './glbLoader';
import { createPostProcessing, createTacticalSkybox } from './graphics';
import {
  WEAPONS,
  WEAPON_ORDER,
  WEAPON_SKINS,
  createWeaponViewModel,
  type WeaponId,
  type WeaponSkinId,
} from './weapons';
import { soundEngine } from './sound';
import { BugGNetwork } from './network';
import './BugG.css';

interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
}

interface ScoreRow {
  id: string;
  name: string;
  kills: number;
  deaths: number;
  isBot?: boolean;
}

interface RadarBlip {
  id: string;
  rx: number; // -1..1 relative to radar
  ry: number;
}

interface OperatorEntity {
  id: string;
  name: string;
  group: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  hp: number;
  kills: number;
  deaths: number;
  isBot: boolean;
  velocity: THREE.Vector3;
  nextDecisionAt: number;
  strafeDir: number;
  nextShotAt: number;
  respawnAt: number;
}

interface ThrownGrenade {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  explodeAt: number;
}

function createOperatorMesh(id: string, colorHex: number): {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const placeholderGroup = new THREE.Group();
  group.add(placeholderGroup);

  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.25, 0.5), hitboxMat);
  bodyMesh.position.y = 0.85;
  bodyMesh.userData = { entityId: id, isHead: false };

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), hitboxMat);
  headMesh.position.y = 1.65;
  headMesh.userData = { entityId: id, isHead: true };

  // Placeholder visual enquanto bot_mask.glb carrega
  const bodyVis = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.15, 0.45),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 })
  );
  bodyVis.position.y = 0.9;
  const headVis = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshStandardMaterial({ color: 0xd9b391, roughness: 0.6 })
  );
  headVis.position.y = 1.68;
  placeholderGroup.add(bodyVis, headVis);

  group.add(bodyMesh, headMesh);

  void loadGlbAsset('./models/bot_mask.glb').then((raw) => {
    const model = normalizeCharacterModel(raw, 1.82);
    // Rotaciona se necessário para olhar na direção -Z
    model.rotation.y = Math.PI;
    placeholderGroup.visible = false;
    group.add(model);
  }).catch(() => {});

  return { group, headMesh, bodyMesh };
}

function resolveCircleCollisions(
  pos: THREE.Vector3,
  radius: number,
  colliders: BoxCollider[]
): boolean {
  let grounded = false;
  for (const c of colliders) {
    const feetY = pos.y - 1.65;
    const headY = pos.y + 0.15;
    if (headY <= c.minY || feetY >= c.maxY) continue;

    if (
      feetY >= c.maxY - 0.35 &&
      pos.x > c.minX - radius &&
      pos.x < c.maxX + radius &&
      pos.z > c.minZ - radius &&
      pos.z < c.maxZ + radius
    ) {
      pos.y = c.maxY + 1.65;
      grounded = true;
      continue;
    }

    const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.0001;
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    }
  }
  return grounded;
}

export default function BugGGame() {
  const mountRef = useRef<HTMLDivElement>(null);

  const [locked, setLocked] = useState(false);
  const [mode, setMode] = useState<'bots' | 'online'>('bots');
  const [skin, setSkin] = useState<WeaponSkinId>('neon');
  const [playerName, setPlayerName] = useState(() => `Player${Math.floor(100 + Math.random() * 899)}`);
  const [roomCode, setRoomCode] = useState('BUGG-101');
  const [copied, setCopied] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  const [mapStatus, setMapStatus] = useState('Carregando mapa Dust2 3D...');

  // HUD state
  const [hp, setHp] = useState(100);
  const [armor, setArmor] = useState(100);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId>('ak47');
  const [grenadesLeft, setGrenadesLeft] = useState(2);
  const [ammoState, setAmmoState] = useState<Record<WeaponId, { mag: number; reserve: number }>>({
    ak47: { mag: WEAPONS.ak47.magSize, reserve: WEAPONS.ak47.reserveMax },
    awp: { mag: WEAPONS.awp.magSize, reserve: WEAPONS.awp.reserveMax },
    deagle: { mag: WEAPONS.deagle.magSize, reserve: WEAPONS.deagle.reserveMax },
  });
  const [reloading, setReloading] = useState(false);
  const [isScoped, setIsScoped] = useState(false);
  const [hitmarker, setHitmarker] = useState<'none' | 'body' | 'head'>('none');
  const [hurtFlash, setHurtFlash] = useState(false);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [radarBlips, setRadarBlips] = useState<RadarBlip[]>([]);

  const modeRef = useRef(mode);
  modeRef.current = mode;
  const skinRef = useRef(skin);
  skinRef.current = skin;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const networkRef = useRef<BugGNetwork | null>(null);
  const gameActionsRef = useRef<{
    requestLock: () => void;
    syncMode: () => void;
    rebuildWeapons: (skinId: WeaponSkinId) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      75,
      container.clientWidth / container.clientHeight,
      0.08,
      180
    );
    scene.add(camera);

    createTacticalSkybox(renderer, scene);
    const composer = createPostProcessing(
      renderer,
      scene,
      camera,
      container.clientWidth,
      container.clientHeight
    );

    let arena: ArenaMapData = buildTacticalArena(scene);
    let disposed = false;

    void loadDust2Map(scene)
      .then((dust2) => {
        if (disposed) return;
        if (arena.rootGroup) {
          scene.remove(arena.rootGroup);
        }
        arena = dust2;
        playerPos.copy(arena.spawnPoints[0]);
        setMapStatus('Mapa: Dust2 3D (GLB)');
        // Reposiciona bots nos spawns reais da Dust2
        let botIdx = 0;
        entities.forEach((ent) => {
          if (ent.isBot) {
            const sp = arena.spawnPoints[(botIdx + 1) % arena.spawnPoints.length];
            ent.group.position.set(sp.x, sp.y - 1.65, sp.z);
            botIdx++;
          }
        });
      })
      .catch(() => {
        if (!disposed) setMapStatus('Mapa: Arena Tática');
      });

    // Viewmodels
    const viewModelAnchor = new THREE.Group();
    camera.add(viewModelAnchor);

    let viewModels: Record<
      WeaponId,
      { group: THREE.Group; muzzlePoint: THREE.Object3D; muzzleFlash: THREE.Mesh }
    > = {
      ak47: createWeaponViewModel('ak47', skinRef.current),
      awp: createWeaponViewModel('awp', skinRef.current),
      deagle: createWeaponViewModel('deagle', skinRef.current),
    };

    const mountViewModels = (activeId: WeaponId) => {
      for (const id of WEAPON_ORDER) {
        viewModels[id].group.position.set(0.26, -0.24, -0.45);
        viewModels[id].group.visible = id === activeId;
        viewModelAnchor.add(viewModels[id].group);
      }
    };
    mountViewModels('ak47');

    const muzzleFlashLight = new THREE.PointLight(0xffaa44, 0, 10);
    muzzleFlashLight.position.set(0.2, -0.1, -0.9);
    camera.add(muzzleFlashLight);

    // Player Physics State
    const playerPos = arena.spawnPoints[0].clone();
    const playerVel = new THREE.Vector3();
    let yaw = -Math.PI * 0.25;
    let pitch = 0;
    let onGround = true;
    let playerHp = 100;
    let playerArmor = 100;
    let playerKills = 0;
    let playerDeaths = 0;
    let heGrenades = 2;

    let currentWeapon: WeaponId = 'ak47';
    const ammo = {
      ak47: { mag: WEAPONS.ak47.magSize, reserve: WEAPONS.ak47.reserveMax },
      awp: { mag: WEAPONS.awp.magSize, reserve: WEAPONS.awp.reserveMax },
      deagle: { mag: WEAPONS.deagle.magSize, reserve: WEAPONS.deagle.reserveMax },
    };
    let isReloading = false;
    let reloadEndAt = 0;
    let lastShotAt = 0;
    let muzzleFlashUntil = 0;
    let isMouseDown = false;
    let isAds = false;
    let recoilOffset = 0;
    let bobPhase = 0;

    const entities = new Map<string, OperatorEntity>();
    const tracers: Array<{ line: THREE.Line; expiresAt: number }> = [];
    const sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; expiresAt: number }> = [];
    const decals: BulletDecal[] = [];
    const grenades: ThrownGrenade[] = [];

    const pushKillFeed = (killer: string, victim: string, weapon: string, headshot: boolean) => {
      const entry: KillFeedEntry = {
        id: Date.now() + Math.random(),
        killer,
        victim,
        weapon,
        headshot,
      };
      setKillFeed((prev) => [entry, ...prev].slice(0, 5));
    };

    const refreshScoreboard = () => {
      const rows: ScoreRow[] = [
        {
          id: 'local',
          name: playerNameRef.current,
          kills: playerKills,
          deaths: playerDeaths,
        },
      ];
      entities.forEach((ent) => {
        rows.push({
          id: ent.id,
          name: ent.name,
          kills: ent.kills,
          deaths: ent.deaths,
          isBot: ent.isBot,
        });
      });
      rows.sort((a, b) => b.kills - a.kills);
      setScores(rows);
    };

    const spawnBots = () => {
      entities.forEach((ent, id) => {
        if (ent.isBot) {
          scene.remove(ent.group);
          entities.delete(id);
        }
      });

      if (modeRef.current !== 'bots') {
        refreshScoreboard();
        return;
      }

      const botNames = ['BOT_Alpha', 'BOT_Viper', 'BOT_Ghost', 'BOT_Kobra'];
      botNames.forEach((name, idx) => {
        const id = `bot-${idx}`;
        const { group, headMesh, bodyMesh } = createOperatorMesh(id, 0xb91c1c);
        const sp = arena.spawnPoints[(idx + 1) % arena.spawnPoints.length];
        group.position.set(sp.x, sp.y - 1.65, sp.z);
        scene.add(group);
        entities.set(id, {
          id,
          name,
          group,
          headMesh,
          bodyMesh,
          hp: 100,
          kills: 0,
          deaths: 0,
          isBot: true,
          velocity: new THREE.Vector3(),
          nextDecisionAt: 0,
          strafeDir: idx % 2 === 0 ? 1 : -1,
          nextShotAt: performance.now() + 1500 + idx * 400,
          respawnAt: 0,
        });
      });
      refreshScoreboard();
    };

    const net = new BugGNetwork();
    networkRef.current = net;

    const connectOnline = () => {
      entities.forEach((ent, id) => {
        scene.remove(ent.group);
        entities.delete(id);
      });

      net.connect(roomCode, {
        onPeerJoin: (peerId) => {
          setPeerCount((c) => c + 1);
          const { group, headMesh, bodyMesh } = createOperatorMesh(peerId, 0x0284c7);
          scene.add(group);
          entities.set(peerId, {
            id: peerId,
            name: `Operador_${peerId.slice(0, 4)}`,
            group,
            headMesh,
            bodyMesh,
            hp: 100,
            kills: 0,
            deaths: 0,
            isBot: false,
            velocity: new THREE.Vector3(),
            nextDecisionAt: 0,
            strafeDir: 1,
            nextShotAt: 0,
            respawnAt: 0,
          });
          refreshScoreboard();
        },
        onPeerLeave: (peerId) => {
          setPeerCount((c) => Math.max(0, c - 1));
          const ent = entities.get(peerId);
          if (ent) {
            scene.remove(ent.group);
            entities.delete(peerId);
          }
          refreshScoreboard();
        },
        onState: (peerId, state) => {
          let ent = entities.get(peerId);
          if (!ent) {
            const { group, headMesh, bodyMesh } = createOperatorMesh(peerId, 0x0284c7);
            scene.add(group);
            ent = {
              id: peerId,
              name: state.name,
              group,
              headMesh,
              bodyMesh,
              hp: state.hp,
              kills: state.kills,
              deaths: state.deaths,
              isBot: false,
              velocity: new THREE.Vector3(),
              nextDecisionAt: 0,
              strafeDir: 1,
              nextShotAt: 0,
              respawnAt: 0,
            };
            entities.set(peerId, ent);
          }
          ent.name = state.name;
          ent.hp = state.hp;
          ent.kills = state.kills;
          ent.deaths = state.deaths;
          ent.group.visible = state.hp > 0;
          ent.group.position.set(state.x, state.y - 1.65, state.z);
          ent.group.rotation.y = state.yaw;
        },
        onShot: (_peerId, shot) => {
          const origin = new THREE.Vector3(shot.ox, shot.oy, shot.oz);
          const dir = new THREE.Vector3(shot.dx, shot.dy, shot.dz);
          spawnTracer(origin, origin.clone().addScaledVector(dir, 45), WEAPONS[shot.weapon].tracerColor);
        },
        onHit: (hit) => {
          if (hit.targetId === 'all' || hit.targetId === 'local') {
            applyLocalDamage(hit.damage, hit.attackerName, WEAPONS[hit.weapon].name, hit.headshot);
          }
        },
      });
    };

    const syncMode = () => {
      if (modeRef.current === 'bots') {
        net.disconnect();
        setPeerCount(0);
        spawnBots();
      } else {
        spawnBots();
        connectOnline();
      }
    };

    spawnBots();

    gameActionsRef.current = {
      requestLock: () => {
        renderer.domElement.requestPointerLock();
      },
      syncMode,
      rebuildWeapons: (skinId: WeaponSkinId) => {
        for (const id of WEAPON_ORDER) {
          viewModelAnchor.remove(viewModels[id].group);
        }
        viewModels = {
          ak47: createWeaponViewModel('ak47', skinId),
          awp: createWeaponViewModel('awp', skinId),
          deagle: createWeaponViewModel('deagle', skinId),
        };
        mountViewModels(currentWeapon);
      },
    };

    const spawnTracer = (start: THREE.Vector3, end: THREE.Vector3, color: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      tracers.push({ line, expiresAt: performance.now() + 80 });
    };

    const spawnSparks = (pos: THREE.Vector3, color: number, count = 7) => {
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.055, 0.055),
          new THREE.MeshBasicMaterial({ color })
        );
        mesh.position.copy(pos);
        scene.add(mesh);
        sparks.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 7,
            Math.random() * 5 + 1.5,
            (Math.random() - 0.5) * 7
          ),
          expiresAt: performance.now() + 300,
        });
      }
    };

    const applyLocalDamage = (
      dmg: number,
      attackerName: string,
      weaponName: string,
      headshot: boolean
    ) => {
      if (playerHp <= 0) return;
      soundEngine.playHurt();
      setHurtFlash(true);
      setTimeout(() => setHurtFlash(false), 180);

      const absorbed = Math.min(playerArmor, Math.floor(dmg * 0.35));
      playerArmor = Math.max(0, playerArmor - absorbed);
      playerHp = Math.max(0, playerHp - (dmg - absorbed));
      setHp(playerHp);
      setArmor(playerArmor);

      if (playerHp <= 0) {
        playerDeaths += 1;
        pushKillFeed(attackerName, playerNameRef.current, weaponName, headshot);
        refreshScoreboard();
        setTimeout(() => {
          const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
          playerPos.copy(sp);
          playerHp = 100;
          playerArmor = 100;
          heGrenades = 2;
          setHp(100);
          setArmor(100);
          setGrenadesLeft(2);
        }, 1200);
      }
    };

    const switchWeapon = (id: WeaponId) => {
      if (currentWeapon === id) return;
      isReloading = false;
      setReloading(false);
      isAds = false;
      setIsScoped(false);
      viewModels[currentWeapon].group.visible = false;
      currentWeapon = id;
      viewModels[currentWeapon].group.visible = true;
      setActiveWeapon(id);
    };

    const startReload = () => {
      const spec = WEAPONS[currentWeapon];
      const st = ammo[currentWeapon];
      if (isReloading || st.mag >= spec.magSize || st.reserve <= 0) return;
      isReloading = true;
      reloadEndAt = performance.now() + spec.reloadMs;
      setReloading(true);
      isAds = false;
      setIsScoped(false);
      soundEngine.playReload();
    };

    const throwHeGrenade = () => {
      if (heGrenades <= 0 || document.pointerLockElement !== renderer.domElement) return;
      heGrenades -= 1;
      setGrenadesLeft(heGrenades);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0x365314,
          emissive: 0xef4444,
          emissiveIntensity: 0.7,
        })
      );
      const dir = new THREE.Vector3(0, 0.22, -1).normalize().applyQuaternion(camera.quaternion);
      mesh.position.copy(camera.position).addScaledVector(dir, 0.8);
      scene.add(mesh);

      grenades.push({
        mesh,
        vel: dir.multiplyScalar(17).add(new THREE.Vector3(0, 3.5, 0)),
        explodeAt: performance.now() + 1450,
      });
    };

    const fireWeapon = () => {
      const now = performance.now();
      const spec = WEAPONS[currentWeapon];
      if (isReloading) return;
      if (now - lastShotAt < spec.fireRateMs) return;

      const st = ammo[currentWeapon];
      if (st.mag <= 0) {
        startReload();
        return;
      }

      lastShotAt = now;
      st.mag -= 1;
      setAmmoState({
        ak47: { ...ammo.ak47 },
        awp: { ...ammo.awp },
        deagle: { ...ammo.deagle },
      });

      soundEngine.playShot(currentWeapon);
      muzzleFlashLight.intensity = 12;
      muzzleFlashUntil = now + 45;
      viewModels[currentWeapon].muzzleFlash.visible = true;
      viewModels[currentWeapon].muzzleFlash.rotation.z = Math.random() * Math.PI;
      recoilOffset = Math.min(0.16, recoilOffset + spec.recoilKick);
      pitch = Math.min(Math.PI / 2 - 0.05, pitch + spec.recoilKick * 0.45);

      const speed = Math.hypot(playerVel.x, playerVel.z);
      const spread = (speed > 1 ? spec.moveSpread : spec.baseSpread) * (isAds ? 0.35 : 1);
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * spread,
        -1
      )
        .normalize()
        .applyQuaternion(camera.quaternion);

      const raycaster = new THREE.Raycaster(camera.position.clone(), dir, 0.1, 140);
      const wallHits = raycaster.intersectObjects(arena.wallMeshes, false);
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : 140;

      const targetMeshes: THREE.Object3D[] = [];
      entities.forEach((ent) => {
        if (ent.hp > 0 && ent.group.visible) {
          targetMeshes.push(ent.headMesh, ent.bodyMesh);
        }
      });

      const targetHits = raycaster.intersectObjects(targetMeshes, false);
      const muzzleWorld = new THREE.Vector3();
      viewModels[currentWeapon].muzzlePoint.getWorldPosition(muzzleWorld);

      let endPoint = camera.position.clone().addScaledVector(dir, wallDist);

      if (targetHits.length > 0 && targetHits[0].distance < wallDist) {
        const hit = targetHits[0];
        endPoint = hit.point.clone();
        const { entityId, isHead } = hit.object.userData as {
          entityId: string;
          isHead: boolean;
        };
        const ent = entities.get(entityId);
        if (ent) {
          const dmg = Math.round(spec.damage * (isHead ? spec.headshotMult : 1));
          soundEngine.playHit(isHead);
          setHitmarker(isHead ? 'head' : 'body');
          setTimeout(() => setHitmarker('none'), 140);
          spawnSparks(hit.point, isHead ? 0xff3b30 : 0xfacc15);

          if (ent.isBot) {
            ent.hp -= dmg;
            if (ent.hp <= 0) {
              ent.hp = 0;
              ent.deaths += 1;
              ent.group.visible = false;
              ent.respawnAt = now + 2600;
              playerKills += 1;
              pushKillFeed(playerNameRef.current, ent.name, spec.name, isHead);
              refreshScoreboard();
            }
          } else {
            networkRef.current?.broadcastHit({
              targetId: 'local',
              attackerId: 'peer',
              attackerName: playerNameRef.current,
              damage: dmg,
              headshot: isHead,
              weapon: currentWeapon,
            });
          }
        }
      } else if (wallHits.length > 0) {
        const wh = wallHits[0];
        spawnSparks(wh.point, 0xfbbf24);
        if (wh.face) {
          const normal = wh.face.normal.clone().transformDirection(wh.object.matrixWorld);
          spawnBulletDecal(scene, wh.point, normal, decals);
        }
      }

      spawnTracer(muzzleWorld, endPoint, spec.tracerColor);

      if (modeRef.current === 'online') {
        networkRef.current?.broadcastShot({
          fromName: playerNameRef.current,
          ox: muzzleWorld.x,
          oy: muzzleWorld.y,
          oz: muzzleWorld.z,
          dx: dir.x,
          dy: dir.y,
          dz: dir.z,
          weapon: currentWeapon,
        });
      }
    };

    const keys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === 'Digit1') switchWeapon('ak47');
      if (e.code === 'Digit2') switchWeapon('awp');
      if (e.code === 'Digit3') switchWeapon('deagle');
      if (e.code === 'Digit4' || e.code === 'KeyG') throwHeGrenade();
      if (e.code === 'KeyR') startReload();
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'Tab') setShowScoreboard(false);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      const sens = isAds && WEAPONS[currentWeapon].isSniper ? 0.0008 : 0.0021;
      yaw -= e.movementX * sens;
      pitch = Math.max(
        -Math.PI / 2 + 0.05,
        Math.min(Math.PI / 2 - 0.05, pitch - e.movementY * sens)
      );
    };

    const onMouseDown = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      if (e.button === 0) {
        isMouseDown = true;
        fireWeapon();
      } else if (e.button === 2) {
        isAds = !isAds;
        setIsScoped(isAds && WEAPONS[currentWeapon].isSniper);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) isMouseDown = false;
    };

    const onPointerLockChange = () => {
      const isNowLocked = document.pointerLockElement === renderer.domElement;
      setLocked(isNowLocked);
      if (!isNowLocked) {
        isMouseDown = false;
        keys.clear();
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('resize', onResize);

    let animId = 0;
    let prevTime = performance.now();
    let lastNetSend = 0;
    let lastRadarUpdate = 0;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (now > muzzleFlashUntil) {
        viewModels[currentWeapon].muzzleFlash.visible = false;
      }

      if (isReloading && now >= reloadEndAt) {
        const spec = WEAPONS[currentWeapon];
        const st = ammo[currentWeapon];
        const needed = spec.magSize - st.mag;
        const take = Math.min(needed, st.reserve);
        st.mag += take;
        st.reserve -= take;
        isReloading = false;
        setReloading(false);
        setAmmoState({
          ak47: { ...ammo.ak47 },
          awp: { ...ammo.awp },
          deagle: { ...ammo.deagle },
        });
      }

      if (
        isMouseDown &&
        WEAPONS[currentWeapon].automatic &&
        document.pointerLockElement === renderer.domElement
      ) {
        fireWeapon();
      }

      if (document.pointerLockElement === renderer.domElement) {
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const wish = new THREE.Vector3();

        if (keys.has('KeyW')) wish.add(forward);
        if (keys.has('KeyS')) wish.sub(forward);
        if (keys.has('KeyD')) wish.add(right);
        if (keys.has('KeyA')) wish.sub(right);
        if (wish.lengthSq() > 0) wish.normalize();

        const moveSpeed = keys.has('ShiftLeft') ? 4.2 : 8.4;
        playerVel.x = wish.x * moveSpeed;
        playerVel.z = wish.z * moveSpeed;

        if (keys.has('Space') && onGround) {
          playerVel.y = 7.4;
          onGround = false;
        }
      } else {
        playerVel.x *= 0.85;
        playerVel.z *= 0.85;
      }

      playerVel.y -= 20 * dt;
      playerPos.addScaledVector(playerVel, dt);

      if (arena.isMeshMap) {
        const res = resolveMeshCollisions(playerPos, 0.48, arena.wallMeshes);
        if (res.grounded) {
          playerVel.y = Math.max(0, playerVel.y);
          onGround = true;
        } else if (playerPos.y < -15) {
          playerPos.copy(arena.spawnPoints[0]);
          playerVel.set(0, 0, 0);
        }
      } else {
        if (playerPos.y <= 1.65) {
          playerPos.y = 1.65;
          playerVel.y = 0;
          onGround = true;
        }
        if (resolveCircleCollisions(playerPos, 0.45, arena.colliders)) {
          playerVel.y = Math.max(0, playerVel.y);
          onGround = true;
        }
      }

      camera.position.copy(playerPos);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      const targetFov = isAds ? WEAPONS[currentWeapon].adsFov : 75;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * 0.22;
        camera.updateProjectionMatrix();
      }

      const horizSpeed = Math.hypot(playerVel.x, playerVel.z);
      if (horizSpeed > 0.5 && onGround) bobPhase += dt * 10;
      recoilOffset *= 0.82;
      muzzleFlashLight.intensity *= 0.55;

      const activeVm = viewModels[currentWeapon].group;
      const targetX = isAds ? 0 : 0.26;
      const targetY = isAds ? -0.18 : -0.24;
      activeVm.visible = !(isAds && WEAPONS[currentWeapon].isSniper);
      activeVm.position.x += (targetX + Math.sin(bobPhase * 0.5) * 0.008 - activeVm.position.x) * 0.2;
      activeVm.position.y += (targetY + Math.abs(Math.cos(bobPhase)) * 0.01 - activeVm.position.y) * 0.2;
      activeVm.position.z = -0.45 + recoilOffset;
      activeVm.rotation.x = isReloading ? -0.55 : recoilOffset * 1.8;

      // Update Grenades
      for (let i = grenades.length - 1; i >= 0; i--) {
        const g = grenades[i];
        g.vel.y -= 18 * dt;
        g.mesh.position.addScaledVector(g.vel, dt);
        if (g.mesh.position.y < 0.15) {
          g.mesh.position.y = 0.15;
          g.vel.y *= -0.45;
          g.vel.x *= 0.72;
          g.vel.z *= 0.72;
        }
        if (now >= g.explodeAt) {
          const expPos = g.mesh.position.clone();
          soundEngine.playExplosion();
          spawnSparks(expPos, 0xff6b2c, 18);
          scene.remove(g.mesh);
          g.mesh.geometry.dispose();
          grenades.splice(i, 1);

          entities.forEach((ent) => {
            if (ent.hp <= 0 || !ent.isBot) return;
            const d = ent.group.position.distanceTo(expPos);
            if (d < 7.5) {
              const dmg = Math.round(115 * (1 - d / 7.5));
              ent.hp -= dmg;
              if (ent.hp <= 0) {
                ent.hp = 0;
                ent.deaths += 1;
                ent.group.visible = false;
                ent.respawnAt = now + 2600;
                playerKills += 1;
                pushKillFeed(playerNameRef.current, ent.name, 'HE Grenade', false);
                refreshScoreboard();
              }
            }
          });
        }
      }

      // Update Bots AI
      entities.forEach((ent) => {
        if (!ent.isBot) return;
        if (ent.hp <= 0) {
          if (now >= ent.respawnAt) {
            const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
            ent.group.position.set(sp.x, sp.y - 1.65, sp.z);
            ent.hp = 100;
            ent.group.visible = true;
          }
          return;
        }

        const botHead = ent.group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
        const toPlayer = playerPos.clone().sub(botHead);
        const dist = toPlayer.length();
        ent.group.rotation.y = Math.atan2(-toPlayer.x, -toPlayer.z);

        if (now >= ent.nextDecisionAt) {
          ent.strafeDir = Math.random() > 0.5 ? 1 : -1;
          ent.nextDecisionAt = now + 900 + Math.random() * 1200;
        }

        const dirFlat = new THREE.Vector3(toPlayer.x, 0, toPlayer.z).normalize();
        const strafe = new THREE.Vector3(-dirFlat.z, 0, dirFlat.x).multiplyScalar(ent.strafeDir);
        const moveVec = dist > 12 ? dirFlat.addScaledVector(strafe, 0.5) : strafe;
        const botPos = ent.group.position.clone().add(new THREE.Vector3(0, 1.65, 0));
        botPos.addScaledVector(moveVec.normalize(), 3.6 * dt);
        if (arena.isMeshMap) {
          resolveMeshCollisions(botPos, 0.45, arena.wallMeshes);
          ent.group.position.set(botPos.x, botPos.y - 1.65, botPos.z);
        } else {
          resolveCircleCollisions(botPos, 0.45, arena.colliders);
          ent.group.position.set(botPos.x, 0, botPos.z);
        }

        if (now >= ent.nextShotAt && dist < 38 && playerHp > 0) {
          ent.nextShotAt = now + 950 + Math.random() * 750;
          const ray = new THREE.Raycaster(botHead, toPlayer.clone().normalize(), 0.2, dist);
          const blocked = ray.intersectObjects(arena.wallMeshes, false);
          if (blocked.length === 0) {
            spawnTracer(
              botHead,
              playerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.3, (Math.random() - 0.5) * 0.6)),
              0xff453a
            );
            if (Math.random() < 0.42) {
              applyLocalDamage(14, ent.name, 'AK-47', false);
            }
          }
        }
      });

      // Update Radar (~12Hz)
      if (now - lastRadarUpdate > 85) {
        lastRadarUpdate = now;
        const blips: RadarBlip[] = [];
        const cosY = Math.cos(-yaw);
        const sinY = Math.sin(-yaw);
        entities.forEach((ent) => {
          if (ent.hp <= 0) return;
          const dx = ent.group.position.x - playerPos.x;
          const dz = ent.group.position.z - playerPos.z;
          const rx = (dx * cosY - dz * sinY) / 36;
          const ry = (dx * sinY + dz * cosY) / 36;
          const len = Math.hypot(rx, ry);
          const clampedX = len > 0.9 ? (rx / len) * 0.9 : rx;
          const clampedY = len > 0.9 ? (ry / len) * 0.9 : ry;
          blips.push({ id: ent.id, rx: clampedX, ry: clampedY });
        });
        setRadarBlips(blips);
      }

      // Broadcast Online State
      if (modeRef.current === 'online' && now - lastNetSend > 50) {
        lastNetSend = now;
        networkRef.current?.broadcastState({
          name: playerNameRef.current,
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          yaw,
          weapon: currentWeapon,
          hp: playerHp,
          kills: playerKills,
          deaths: playerDeaths,
        });
      }

      // Cleanup tracers, sparks, decals
      for (let i = tracers.length - 1; i >= 0; i--) {
        if (now >= tracers[i].expiresAt) {
          scene.remove(tracers[i].line);
          tracers[i].line.geometry.dispose();
          tracers.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.vel.y -= 14 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        if (now >= s.expiresAt) {
          scene.remove(s.mesh);
          s.mesh.geometry.dispose();
          sparks.splice(i, 1);
        }
      }
      for (let i = decals.length - 1; i >= 0; i--) {
        if (now >= decals[i].expiresAt) {
          scene.remove(decals[i].mesh);
          decals[i].mesh.geometry.dispose();
          decals.splice(i, 1);
        }
      }

      composer.render();
    };

    animId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      net.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('resize', onResize);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      composer.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []);

  const handleEnterMatch = () => {
    gameActionsRef.current?.syncMode();
    gameActionsRef.current?.rebuildWeapons(skin);
    gameActionsRef.current?.requestLock();
  };

  const handleCopyRoom = () => {
    void navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const curAmmo = ammoState[activeWeapon];

  return (
    <div className="bugg-root" onContextMenu={(e) => e.preventDefault()}>
      <div className="bugg-canvas-mount" ref={mountRef} />

      {isScoped && (
        <div className="bugg-scope">
          <div className="bugg-scope-line-h" />
          <div className="bugg-scope-line-v" />
          <div className="bugg-scope-dot" />
        </div>
      )}

      {locked && !isScoped && (
        <div className="bugg-crosshair">
          <div className="ch-arm ch-top" />
          <div className="ch-arm ch-bottom" />
          <div className="ch-arm ch-left" />
          <div className="ch-arm ch-right" />
          <div className="ch-dot" />
        </div>
      )}

      {hitmarker !== 'none' && (
        <div className={`bugg-hitmarker ${hitmarker === 'head' ? 'headshot' : ''}`} />
      )}

      {hurtFlash && <div className="bugg-damage-vignette" />}

      <div className="bugg-top-info">
        <div className="bugg-radar">
          <div className="radar-ring" />
          <div className="radar-player" />
          {radarBlips.map((b) => (
            <div
              key={b.id}
              className="radar-dot"
              style={{
                left: `${50 + b.rx * 46}%`,
                top: `${50 + b.ry * 46}%`,
              }}
            />
          ))}
        </div>
        <span className="bugg-pill">
          {mode === 'bots' ? 'MODO: BOTS IA' : `ONLINE P2P • SALA: ${roomCode} (${peerCount + 1})`}
        </span>
      </div>

      <div className="bugg-killfeed">
        {killFeed.map((kf) => (
          <div key={kf.id} className="kf-item">
            <span>{kf.killer}</span>
            <span style={{ color: '#94a3b8' }}>[{kf.weapon}]</span>
            {kf.headshot && <span className="kf-hs">HS</span>}
            <span style={{ color: '#f87171' }}>{kf.victim}</span>
          </div>
        ))}
      </div>

      <div className="bugg-hud-bottom">
        <div className="hud-box">
          <div className="hud-hp-row">
            <div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>VIDA</div>
              <div className="hud-hp-val" style={{ color: hp <= 30 ? '#f87171' : '#fff' }}>
                {hp}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>COLETE</div>
              <div className="hud-hp-val" style={{ fontSize: '1.5rem', color: '#38bdf8' }}>
                {armor}
              </div>
            </div>
          </div>
          <div className="hud-hp-bar">
            <div className={`hud-hp-fill ${hp <= 30 ? 'low' : ''}`} style={{ width: `${hp}%` }} />
          </div>
        </div>

        <div>
          <div className="hud-weapons-strip">
            {WEAPON_ORDER.map((id) => (
              <div key={id} className={`hud-slot ${activeWeapon === id ? 'active' : ''}`}>
                [{WEAPONS[id].slot}] {WEAPONS[id].name.split(' ')[0]}
              </div>
            ))}
            <div className="hud-slot">[4/G] HE x{grenadesLeft}</div>
          </div>
          <div className="hud-box">
            <div className="hud-ammo-val">
              {reloading ? (
                <span style={{ fontSize: '1.25rem', color: '#fbbf24' }}>RECARREGANDO...</span>
              ) : (
                <>
                  {curAmmo.mag}
                  <span className="hud-ammo-reserve">/ {curAmmo.reserve}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {showScoreboard && (
        <div className="bugg-scoreboard">
          <h3>PLACAR DA PARTIDA — BUGG</h3>
          <table className="sb-table">
            <thead>
              <tr>
                <th>Jogador</th>
                <th>Abates (K)</th>
                <th>Mortes (D)</th>
              </tr>
            </thead>
            <tbody>
              {scores.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.name} {row.isBot ? '🤖' : ''}
                  </td>
                  <td>{row.kills}</td>
                  <td>{row.deaths}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!locked && (
        <div className="bugg-overlay">
          <div className="bugg-lobby-card">
            <div className="bugg-lobby-header">
              <div>
                <h2 className="bugg-lobby-title">BUGG • TACTICAL FPS</h2>
                <div className="bugg-lobby-sub">{mapStatus} • Skins • Radar • Online P2P</div>
              </div>
              <Crosshair size={28} color="#ff5a1f" />
            </div>

            <div className="bugg-mode-tabs">
              <button
                className={`mode-tab ${mode === 'bots' ? 'active' : ''}`}
                onClick={() => setMode('bots')}
              >
                <Bot size={16} /> Treino com Bots
              </button>
              <button
                className={`mode-tab ${mode === 'online' ? 'active' : ''}`}
                onClick={() => setMode('online')}
              >
                <Wifi size={16} /> Online (Amigos P2P)
              </button>
            </div>

            <label className="bugg-field">
              <span>Seu Nickname</span>
              <input
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
            </label>

            <div className="bugg-field">
              <span>Skin das Armas</span>
              <div className="skin-row">
                {(Object.keys(WEAPON_SKINS) as WeaponSkinId[]).map((sId) => (
                  <button
                    key={sId}
                    type="button"
                    className={`skin-chip ${skin === sId ? 'active' : ''}`}
                    onClick={() => setSkin(sId)}
                  >
                    {WEAPON_SKINS[sId].name}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'online' && (
              <label className="bugg-field">
                <span>Código da Sala (envie o mesmo código pro seu amigo)</span>
                <div className="room-row">
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  />
                  <button type="button" className="btn-secondary" onClick={handleCopyRoom}>
                    {copied ? <Check size={15} color="#4ade80" /> : <Copy size={15} />}
                  </button>
                </div>
              </label>
            )}

            <button className="bugg-play-btn" onClick={handleEnterMatch}>
              ENTRAR NA PARTIDA
            </button>

            <div className="bugg-hint-foot">
              <strong>4 / G</strong> = Granada HE • <strong>ESC</strong> = Pausar / Trocar Skin
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
