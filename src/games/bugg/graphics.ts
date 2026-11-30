import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): EffectComposer {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.42, // subtle tactical bloom for muzzle flash, tracers, neon skins
    0.35,
    0.88
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return composer;
}

export function createTacticalSkybox(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dusk / Tactical sunset sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#070b14');
  grad.addColorStop(0.35, '#132038');
  grad.addColorStop(0.49, '#334155');
  grad.addColorStop(0.53, '#7c3a22');
  grad.addColorStop(0.65, '#1e2430');
  grad.addColorStop(1.0, '#090b10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle stars in upper sky
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.5})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 180, 1.5, 1.5);
  }

  // Sun glow on horizon
  const sunGrad = ctx.createRadialGradient(760, 245, 6, 760, 245, 110);
  sunGrad.addColorStop(0, 'rgba(255, 220, 170, 0.95)');
  sunGrad.addColorStop(0.25, 'rgba(255, 120, 50, 0.45)');
  sunGrad.addColorStop(1, 'rgba(255, 120, 50, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(620, 120, 280, 260);

  const equirectTex = new THREE.CanvasTexture(canvas);
  equirectTex.mapping = THREE.EquirectangularReflectionMapping;
  equirectTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(equirectTex);
  scene.background = equirectTex;
  scene.environment = envRT.texture;
  pmrem.dispose();
}

export function makePbrBumpMap(seedScale = 1, repeat = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2200; i++) {
    const v = Math.floor(95 + Math.random() * 70 * seedScale);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}
