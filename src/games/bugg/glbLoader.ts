import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

/**
 * Carrega um modelo ou mapa .glb/.gltf (ex: ./models/dust2_a.webp.glb)
 * configurando sombras em todas as malhas para uso no BugG.
 */
export async function loadGlbAsset(url: string): Promise<THREE.Group> {
  const gltf = await loader.loadAsync(url);
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return gltf.scene;
}
