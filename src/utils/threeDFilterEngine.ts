/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CustomAIFilter, ThreeDFilterPreset } from '../types/ai';
import { synthesizeBizarreConcept } from './fuzzyPrompt';

export interface ThreeDFilterPresetMeta {
  id: ThreeDFilterPreset;
  labelKey: string;
  primaryColor: string;
  secondaryColor: string;
  accentHex: string;
}

export const THREE_D_FILTER_PRESETS: ThreeDFilterPresetMeta[] = [
  {
    id: 'cyber_visor_3d',
    labelKey: 'preset3dCyberVisor',
    primaryColor: '#06b6d4',
    secondaryColor: '#3b82f6',
    accentHex: '#06b6d4',
  },
  {
    id: 'royal_crown_3d',
    labelKey: 'preset3dRoyalCrown',
    primaryColor: '#f59e0b',
    secondaryColor: '#fbbf24',
    accentHex: '#f59e0b',
  },
  {
    id: 'halo_wings_3d',
    labelKey: 'preset3dHaloWings',
    primaryColor: '#fde047',
    secondaryColor: '#38bdf8',
    accentHex: '#fde047',
  },
  {
    id: 'holo_fox_ears_3d',
    labelKey: 'preset3dFoxEars',
    primaryColor: '#ec4899',
    secondaryColor: '#a855f7',
    accentHex: '#ec4899',
  },
  {
    id: 'neon_glasses_3d',
    labelKey: 'preset3dNeonGlasses',
    primaryColor: '#22d3ee',
    secondaryColor: '#f43f5e',
    accentHex: '#22d3ee',
  },
  {
    id: 'crystal_orbit_3d',
    labelKey: 'preset3dCrystalOrbit',
    primaryColor: '#a855f7',
    secondaryColor: '#38bdf8',
    accentHex: '#a855f7',
  },
  {
    id: 'demon_horns_3d',
    labelKey: 'preset3dDemonHorns',
    primaryColor: '#ef4444',
    secondaryColor: '#f97316',
    accentHex: '#ef4444',
  },
];

export function inferThreeDPresetFromConfig(cfg?: Partial<CustomAIFilter> | null): ThreeDFilterPreset {
  if (cfg?.threeDFilterPreset) return cfg.threeDFilterPreset;
  const hay = `${cfg?.filterName || ''} ${cfg?.headAccessory || ''} ${cfg?.eyeAccessory || ''} ${cfg?.overlayStyle || ''} ${cfg?.playerPrompt || ''}`.toLowerCase();
  if (/couronne|crown|roi|royal|gold/.test(hay)) return 'royal_crown_3d';
  if (/ange|angel|halo|aile|wing/.test(hay)) return 'halo_wings_3d';
  if (/chat|cat|fox|renard|oreille|ear/.test(hay)) return 'holo_fox_ears_3d';
  if (/lunette|glass|sunglass|aviator|neon/.test(hay)) return 'neon_glasses_3d';
  if (/corne|demon|diable|horn|vampire/.test(hay)) return 'demon_horns_3d';
  if (/cristal|crystal|orbit|magi|galaxy/.test(hay)) return 'crystal_orbit_3d';
  return synthesizeBizarreConcept(cfg?.playerPrompt || cfg?.filterName || hay, hay.length).arThreeDPreset;
}

export interface ThreeDFilterSceneHandle {
  updateConfig: (cfg: Partial<CustomAIFilter>) => void;
  setPointerTilt: (nx: number, ny: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
  getCanvas: () => HTMLCanvasElement;
}

/**
 * Creates a self-contained Three.js WebGL overlay scene with Three-Point Studio Lighting,
 * PBR materials, optional GPU particle ring, pointer tracking, context-loss resilience,
 * and complete GPU memory disposal on unmount.
 */
export function mountThreeDFilterScene(
  canvas: HTMLCanvasElement,
  initialConfig: Partial<CustomAIFilter>
): ThreeDFilterSceneHandle {
  const isSoftwareGl = (() => {
    try {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  })();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Needed for clean AR photo snapshot merging
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  let envTexture: THREE.Texture | null = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmrem.dispose();
  } catch {
    // Fallback to directional studio lights if PMREM unsupported
  }

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0.15, 4.4);

  // Three-Point Studio Lighting
  const hemiLight = new THREE.HemisphereLight('#ffffff', '#1e1b4b', 0.9);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
  keyLight.position.set(2.8, 3.6, 4.2);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#38bdf8', 1.1);
  fillLight.position.set(-3.2, -1.2, 2.5);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight('#f59e0b', 1.8, 12);
  rimLight.position.set(0, 2.5, -2.2);
  scene.add(rimLight);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  function trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    disposableGeometries.push(g);
    return g;
  }
  function trackMat<T extends THREE.Material>(m: T): T {
    disposableMaterials.push(m);
    return m;
  }

  let currentGroup: THREE.Group | null = null;
  let particlePoints: THREE.Points | null = null;
  let pointerX = 0;
  let pointerY = 0;
  let activeConfig: Partial<CustomAIFilter> = { ...initialConfig };
  let rafId = 0;
  let isContextLost = false;

  const clearCurrentMeshes = () => {
    if (currentGroup) {
      rootGroup.remove(currentGroup);
      currentGroup = null;
    }
    if (particlePoints) {
      rootGroup.remove(particlePoints);
      particlePoints = null;
    }
    while (disposableGeometries.length > 0) {
      disposableGeometries.pop()?.dispose();
    }
    while (disposableMaterials.length > 0) {
      disposableMaterials.pop()?.dispose();
    }
  };

  const buildPresetGeometry = (cfg: Partial<CustomAIFilter>) => {
    clearCurrentMeshes();
    const preset = inferThreeDPresetFromConfig(cfg);
    const meta = THREE_D_FILTER_PRESETS.find((p) => p.id === preset) || THREE_D_FILTER_PRESETS[0];
    const primary = new THREE.Color(cfg.threeDPrimaryColor || cfg.accentColor || meta.primaryColor);
    const secondary = new THREE.Color(cfg.threeDSecondaryColor || meta.secondaryColor);
    const metalness = Math.max(0.1, Math.min(1, cfg.threeDMetallic ?? 0.78));
    const intensity = Math.max(0.3, Math.min(2, cfg.threeDIntensity ?? 1));

    rimLight.color.copy(primary);
    fillLight.color.copy(secondary);

    const group = new THREE.Group();

    const pbrPrimary = trackMat(
      new THREE.MeshStandardMaterial({
        color: primary,
        emissive: primary,
        emissiveIntensity: 0.32 * intensity,
        metalness,
        roughness: 0.22,
      })
    );

    const pbrSecondary = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: secondary,
        emissive: secondary,
        emissiveIntensity: 0.25 * intensity,
        metalness: 0.3,
        roughness: 0.12,
        transmission: 0.45,
        thickness: 0.6,
        ior: 1.5,
      })
    );

    if (Array.isArray(cfg.threeDCustomNodes) && cfg.threeDCustomNodes.length > 0) {
      cfg.threeDCustomNodes.slice(0, 12).forEach((node) => {
        let geo: THREE.BufferGeometry;
        switch (node.shape) {
          case 'box':
            geo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
            break;
          case 'cone':
            geo = new THREE.ConeGeometry(0.26, 0.62, 14);
            break;
          case 'torus':
            geo = new THREE.TorusGeometry(0.45, 0.08, 14, 36);
            break;
          case 'cylinder':
            geo = new THREE.CylinderGeometry(0.24, 0.24, 0.56, 18);
            break;
          case 'octahedron':
            geo = new THREE.OctahedronGeometry(0.28, 0);
            break;
          case 'ring':
            geo = new THREE.TorusGeometry(0.85, 0.04, 12, 48);
            break;
          case 'sphere':
          default:
            geo = new THREE.SphereGeometry(0.24, 20, 20);
            break;
        }
        trackGeo(geo);
        const nodeColor = node.color ? new THREE.Color(node.color) : primary;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            color: nodeColor,
            emissive: nodeColor,
            emissiveIntensity: (node.emissive ?? 0.32) * intensity,
            metalness: node.metalness ?? metalness,
            roughness: node.roughness ?? 0.22,
          })
        );
        const mesh = new THREE.Mesh(geo, mat);
        const px = Array.isArray(node.pos) ? Number(node.pos[0]) || 0 : 0;
        const py = Array.isArray(node.pos) ? Number(node.pos[1]) || 0 : 0;
        const pz = Array.isArray(node.pos) ? Number(node.pos[2]) || 0 : 0;
        mesh.position.set(px, py, pz);
        if (Array.isArray(node.rot)) {
          mesh.rotation.set(Number(node.rot[0]) || 0, Number(node.rot[1]) || 0, Number(node.rot[2]) || 0);
        }
        if (Array.isArray(node.scale)) {
          mesh.scale.set(
            Math.max(0.15, Math.min(3, Number(node.scale[0]) || 1)),
            Math.max(0.15, Math.min(3, Number(node.scale[1]) || 1)),
            Math.max(0.15, Math.min(3, Number(node.scale[2]) || 1))
          );
        }
        mesh.userData.customMotion = {
          baseY: py,
          baseRotY: mesh.rotation.y,
          orbitSpeed: Number(node.orbitSpeed) || 0,
          bobAmp: Number(node.bobAmp) || 0,
        };
        group.add(mesh);
      });
    } else if (preset === 'cyber_visor_3d') {
      // Curved cybernetic AR visor positioned across eye-line + side emitters
      const visorGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 0.42, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.72));
      const visor = new THREE.Mesh(visorGeo, pbrSecondary);
      visor.position.set(0, 0.22, 0.12);
      group.add(visor);

      const frameGeo = trackGeo(new THREE.TorusGeometry(1.16, 0.045, 12, 40, Math.PI * 0.74));
      const topFrame = new THREE.Mesh(frameGeo, pbrPrimary);
      topFrame.rotation.x = Math.PI / 2;
      topFrame.rotation.z = -Math.PI * 0.37;
      topFrame.position.set(0, 0.44, 0.12);
      group.add(topFrame);

      [-0.95, 0.95].forEach((x) => {
        const pod = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.16, 1)), pbrPrimary);
        pod.position.set(x, 0.22, 0.45);
        group.add(pod);
      });
    } else if (preset === 'royal_crown_3d') {
      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.86, 0.09, 16, 42)), pbrPrimary);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 1.05, 0);
      group.add(band);

      const spikes = 7;
      for (let i = 0; i < spikes; i++) {
        const angle = (i / spikes) * Math.PI * 2;
        const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.48, 6)), pbrPrimary);
        cone.position.set(Math.cos(angle) * 0.84, 1.32, Math.sin(angle) * 0.84);
        group.add(cone);

        const gem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), pbrSecondary);
        gem.position.set(Math.cos(angle) * 0.84, 1.58, Math.sin(angle) * 0.84);
        group.add(gem);
      }
    } else if (preset === 'halo_wings_3d') {
      const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.75, 0.06, 18, 48)), pbrPrimary);
      halo.rotation.x = Math.PI / 2.2;
      halo.position.set(0, 1.38, 0);
      group.add(halo);

      // Orbiting light beads
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const orb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 16, 16)), pbrSecondary);
        orb.position.set(Math.cos(a) * 1.15, 0.85 + Math.sin(a * 2) * 0.15, Math.sin(a) * 0.7);
        group.add(orb);
      }
    } else if (preset === 'holo_fox_ears_3d') {
      [-0.65, 0.65].forEach((x, idx) => {
        const ear = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.78, 4)), pbrPrimary);
        ear.position.set(x, 1.24, 0.1);
        ear.rotation.z = idx === 0 ? 0.25 : -0.25;
        group.add(ear);

        const inner = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.5, 4)), pbrSecondary);
        inner.position.set(x * 0.96, 1.2, 0.18);
        inner.rotation.z = idx === 0 ? 0.25 : -0.25;
        group.add(inner);
      });
    } else if (preset === 'neon_glasses_3d') {
      [-0.48, 0.48].forEach((x) => {
        const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.045, 14, 32)), pbrPrimary);
        rim.position.set(x, 0.22, 0.85);
        group.add(rim);

        const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.31, 24)), pbrSecondary);
        lens.position.set(x, 0.22, 0.84);
        group.add(lens);
      });
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.05, 0.05)), pbrPrimary);
      bridge.position.set(0, 0.25, 0.85);
      group.add(bridge);
    } else if (preset === 'crystal_orbit_3d') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.2, 0)), i % 2 === 0 ? pbrPrimary : pbrSecondary);
        crystal.position.set(Math.cos(a) * 1.32, 0.25 + Math.sin(a * 2) * 0.35, Math.sin(a) * 0.95);
        crystal.rotation.set(a, a * 0.5, 0);
        group.add(crystal);
      }
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.32, 0.025, 10, 64)), pbrSecondary);
      ring.rotation.x = Math.PI / 2.6;
      ring.position.set(0, 0.25, 0);
      group.add(ring);
    } else {
      // demon_horns_3d
      [-0.58, 0.58].forEach((x, idx) => {
        const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.88, 16)), pbrPrimary);
        horn.position.set(x, 1.24, 0.15);
        horn.rotation.z = idx === 0 ? 0.42 : -0.42;
        horn.rotation.x = -0.2;
        group.add(horn);

        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.035, 10, 24)), pbrSecondary);
        ring.position.set(x * 0.95, 1.0, 0.15);
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
      });
    }

    currentGroup = group;
    rootGroup.add(group);

    // Optional GPU PointsMaterial Particle Field
    if (cfg.threeDParticles !== false) {
      const count = 90;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const radius = 1.15 + Math.random() * 1.1;
        positions[i * 3] = Math.cos(theta) * radius;
        positions[i * 3 + 1] = (Math.random() - 0.3) * 2.4;
        positions[i * 3 + 2] = Math.sin(theta) * radius;
      }
      const pGeo = trackGeo(new THREE.BufferGeometry());
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = trackMat(
        new THREE.PointsMaterial({
          color: primary,
          size: 0.065,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      particlePoints = new THREE.Points(pGeo, pMat);
      rootGroup.add(particlePoints);
    }
  };

  buildPresetGeometry(initialConfig);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    isContextLost = true;
    cancelAnimationFrame(rafId);
  };
  const onContextRestored = () => {
    isContextLost = false;
    buildPresetGeometry(activeConfig);
    startLoop();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const clock = new THREE.Clock();
  const animate = () => {
    if (isContextLost) return;
    rafId = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    if (currentGroup) {
      const preset = inferThreeDPresetFromConfig(activeConfig);
      if (preset === 'crystal_orbit_3d' || preset === 'halo_wings_3d') {
        currentGroup.rotation.y = t * 0.55 + pointerX * 0.45;
      } else {
        currentGroup.rotation.y = Math.sin(t * 0.9) * 0.14 + pointerX * 0.42;
      }
      currentGroup.rotation.x = Math.cos(t * 0.7) * 0.06 - pointerY * 0.28;
      currentGroup.position.y = Math.sin(t * 1.8) * 0.055;
      currentGroup.children.forEach((child, idx) => {
        const cm = child.userData?.customMotion;
        if (cm) {
          if (cm.orbitSpeed) child.rotation.y = cm.baseRotY + t * cm.orbitSpeed;
          if (cm.bobAmp) child.position.y = cm.baseY + Math.sin(t * 2.1 + idx) * cm.bobAmp;
        }
      });
    }

    if (particlePoints) {
      particlePoints.rotation.y = -t * 0.22;
      particlePoints.position.y = Math.sin(t * 1.1) * 0.08;
    }

    renderer.render(scene, camera);
  };

  const startLoop = () => {
    cancelAnimationFrame(rafId);
    animate();
  };
  startLoop();

  return {
    updateConfig(nextCfg: Partial<CustomAIFilter>) {
      activeConfig = { ...activeConfig, ...nextCfg };
      buildPresetGeometry(activeConfig);
    },
    setPointerTilt(nx: number, ny: number) {
      pointerX = Math.max(-1, Math.min(1, nx));
      pointerY = Math.max(-1, Math.min(1, ny));
    },
    resize(width: number, height: number) {
      if (width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    dispose() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      clearCurrentMeshes();
      envTexture?.dispose();
      renderer.dispose();
    },
    getCanvas() {
      return canvas;
    },
  };
}
