import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

/**
 * Carrega e faz cache de um modelo ou mapa .glb/.gltf (ex: ./models/dust2_a.webp.glb)
 * configurando sombras em todas as malhas para uso no BugG.
 */
export function loadGlbAsset(url: string): Promise<THREE.Group> {
  let promise = cache.get(url);
  if (!promise) {
    promise = loader.loadAsync(url).then((gltf) => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return gltf.scene;
    });
    cache.set(url, promise);
  }
  return promise.then((scene) => scene.clone(true));
}

/**
 * Normaliza um modelo de personagem para altura exata (ex: 1.82m) com pés em y=0.
 */
export function normalizeCharacterModel(model: THREE.Group, targetHeight = 1.82): THREE.Group {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  model.scale.setScalar(scale);

  // Recompute after scaling
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;

  wrapper.add(model);
  return wrapper;
}

/**
 * Normaliza um modelo de arma para comprimento padrão e aponta o cano para -Z.
 */
export function normalizeWeaponModel(model: THREE.Group, targetLength = 0.78): THREE.Group {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  // Se a arma estiver deitada ao longo de X, rotaciona para -Z
  if (size.x > size.z * 1.15) {
    model.rotation.y = Math.PI / 2;
  }

  const rotBox = new THREE.Box3().setFromObject(model);
  const rotSize = new THREE.Vector3();
  rotBox.getSize(rotSize);

  const maxAxis = Math.max(rotSize.x, rotSize.y, rotSize.z, 0.001);
  const scale = targetLength / maxAxis;
  model.scale.setScalar(scale);

  const finalBox = new THREE.Box3().setFromObject(model);
  const finalCenter = new THREE.Vector3();
  finalBox.getCenter(finalCenter);
  model.position.sub(finalCenter);

  wrapper.add(model);
  return wrapper;
}
