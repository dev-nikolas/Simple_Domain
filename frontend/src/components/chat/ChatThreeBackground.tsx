import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ChatThreeBackgroundProps {
  isGenerating?: boolean;
}

function readToken(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function toColor(value: string, fallback: THREE.ColorRepresentation): THREE.Color {
  const c = new THREE.Color();
  try {
    c.set(value);
    if (Number.isNaN(c.r)) c.set(fallback);
  } catch {
    c.set(fallback);
  }
  return c;
}

const FALLBACK = {
  bg: 0x121212,
  surface1: 0x1a1a1a,
  surface2: 0x232323,
  accent: 0xc58b2b,
  white: 0xffffff,
} as const;

export const ChatThreeBackground: React.FC<ChatThreeBackgroundProps> = ({ isGenerating = false }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const generatingRef = useRef(isGenerating);

  useEffect(() => {
    generatingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bg = toColor(readToken('--bg', ''), FALLBACK.bg);
    const surface1 = toColor(readToken('--surface-1', ''), FALLBACK.surface1);
    const surface2 = toColor(readToken('--surface-2', ''), FALLBACK.surface2);
    const accent = toColor(readToken('--accent', ''), FALLBACK.accent);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(bg.getHex(), 8, 26);

    const w = mount.clientWidth || 1;
    const h = mount.clientHeight || 1;
    let aspect = w / h;
    const getD = (a: number) => (a < 0.8 ? 8.8 : a < 1.2 ? 8.0 : 7.2);
    let d = getD(aspect);
    const camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 0.1, 60);
    // Isometric angle
    camera.position.set(10, 10, 10);
    camera.lookAt(0, -0.2, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    const isSmall = w < 640;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.25 : 1.5));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(FALLBACK.white, 0.55);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(FALLBACK.white, 0.55);
    key.position.set(6, 12, 4);
    scene.add(key);
    const accentLight = new THREE.PointLight(accent.getHex(), 2.2, 18, 2);
    accentLight.position.set(0, 2.2, 0);
    scene.add(accentLight);

    // Floor grid of tiles
    const grid = 9;
    const spacing = 1.18;
    const tileGeo = new THREE.BoxGeometry(1, 0.28, 1);
    const tileMat = new THREE.MeshStandardMaterial({ color: surface1, roughness: 0.72, metalness: 0.18 });
    const tiles = new THREE.InstancedMesh(tileGeo, tileMat, grid * grid);
    tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(tiles);

    const dummy = new THREE.Object3D();
    const positions: { x: number; z: number; dist: number; idx: number }[] = [];
    let idx = 0;
    const offset = ((grid - 1) * spacing) / 2;
    for (let gx = 0; gx < grid; gx++) {
      for (let gz = 0; gz < grid; gz++) {
        const x = gx * spacing - offset;
        const z = gz * spacing - offset;
        const dist = Math.sqrt(x * x + z * z);
        dummy.position.set(x, -0.2, z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tiles.setMatrixAt(idx, dummy.matrix);
        // subtle color variation
        const mix = surface1.clone().lerp(surface2, (gx + gz) % 2 === 0 ? 0.35 : 0.05);
        tiles.setColorAt(idx, mix);
        positions.push({ x, z, dist, idx });
        idx++;
      }
    }
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;

    // Central hero block (glowing core)
    const coreGeo = new THREE.BoxGeometry(1.05, 1.05, 1.05);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: accent.clone().multiplyScalar(0.35),
      emissive: accent,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92,
      clearcoat: 0.6,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 0.45, 0);
    scene.add(core);

    // Translucent top cap
    const capGeo = new THREE.BoxGeometry(1.12, 0.18, 1.12);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: accent.clone().lerp(new THREE.Color(0xffffff), 0.35),
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.28,
      transmission: 0.0,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(0, 1.05, 0);
    scene.add(cap);

    // Base glow plane
    const glowGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const glowMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.12 });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, -0.04, 0);
    scene.add(glow);

    let frame = 0;
    let running = true;
    const clock = new THREE.Clock();

    const renderFrame = (t: number) => {
      const pulse = generatingRef.current ? 1 : 0;
      const breathe = Math.sin(t * 0.9) * 0.06;
      const genBoost = pulse ? (Math.sin(t * 2.4) * 0.08 + 0.08) : 0;
      core.position.y = 0.45 + breathe + genBoost;
      cap.position.y = 1.05 + breathe + genBoost;
      core.rotation.y = t * 0.18;
      cap.rotation.y = t * 0.18;
      (core.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.85 + (pulse ? 0.45 + Math.sin(t * 3.0) * 0.2 : Math.sin(t * 1.2) * 0.1);
      accentLight.intensity = 2.0 + (pulse ? 1.2 + Math.sin(t * 3.0) * 0.4 : Math.sin(t * 1.0) * 0.25);
      glowMat.opacity = 0.1 + (pulse ? 0.08 : 0.03) + Math.sin(t * 1.5) * 0.02;

      for (const p of positions) {
        const wave = Math.sin(t * 1.2 - p.dist * 0.9) * (pulse ? 0.06 : 0.03);
        const isCenter = p.dist < 0.2;
        const lift = isCenter ? -0.06 : wave;
        dummy.position.set(p.x, -0.2 + lift, p.z);
        const s = isCenter ? 0.001 : 1; // hide tile under core
        dummy.scale.set(s, isCenter ? 0.001 : 1 + Math.max(0, wave) * 0.4, s);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        tiles.setMatrixAt(p.idx, dummy.matrix);
      }
      tiles.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    };

    const animate = () => {
      if (!running) return;
      frame = requestAnimationFrame(animate);
      renderFrame(clock.getElapsedTime());
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!reduced) {
        running = true;
        clock.getDelta(); // reset delta
        animate();
      }
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = entry.contentRect.width || 1;
        const ch = entry.contentRect.height || 1;
        const a = cw / ch;
        aspect = a;
        d = getD(a);
        camera.left = -d * a;
        camera.right = d * a;
        camera.top = d;
        camera.bottom = -d;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cw < 640 ? 1.25 : 1.5));
        renderer.setSize(cw, ch);
      }
    });
    ro.observe(mount);
    document.addEventListener('visibilitychange', onVisibility);

    if (reduced) {
      renderFrame(0.8);
    } else {
      animate();
    }

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
      tileGeo.dispose();
      tileMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      capGeo.dispose();
      capMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 pointer-events-none z-0" aria-hidden="true" />;
};

export default ChatThreeBackground;
