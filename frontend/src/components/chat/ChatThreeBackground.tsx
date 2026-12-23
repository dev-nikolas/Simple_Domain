import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ChatThreeBackgroundProps {
  isGenerating?: boolean;
  className?: string;
}

function readToken(name: string): string {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function toColor(value: string, fallback: THREE.ColorRepresentation): THREE.Color {
  const c = new THREE.Color();
  try {
    if (value) c.set(value);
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

/** Returns true when the browser can create a WebGL context. */
function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export const ChatThreeBackground: React.FC<ChatThreeBackgroundProps> = ({
  isGenerating = false,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const generatingRef = useRef(isGenerating);
  const [supported, setSupported] = useState<boolean>(true);

  useEffect(() => {
    generatingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (!supportsWebGL()) {
      setSupported(false);
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setSupported(false);
      return;
    }
    const bg = toColor(readToken('--bg'), FALLBACK.bg);
    const surface1 = toColor(readToken('--surface-1'), FALLBACK.surface1);
    const surface2 = toColor(readToken('--surface-2'), FALLBACK.surface2);
    const accent = toColor(readToken('--accent'), FALLBACK.accent);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(bg.getHex(), 14, 38);

    const w = mount.clientWidth || 1;
    const h = mount.clientHeight || 1;
    let aspect = w / h;
    const getD = (a: number) => (a < 0.8 ? 8.8 : a < 1.2 ? 8.0 : 7.2);
    let d = getD(aspect);
    const camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 0.1, 70);
    camera.position.set(10, 10, 10);
    camera.lookAt(0, 0.8, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setSupported(false);
      return;
    }
    const isSmall = w < 640;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.25 : 1.5));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(FALLBACK.white, 0.8));
    const key = new THREE.DirectionalLight(FALLBACK.white, 1.1);
    key.position.set(6, 12, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(accent.clone().lerp(new THREE.Color(FALLBACK.white), 0.65).getHex(), 0.45);
    fill.position.set(-8, 6, -6);
    scene.add(fill);
    const accentLight = new THREE.PointLight(accent.getHex(), 3.8, 18, 1.5);
    accentLight.position.set(0, 2.4, 0);
    scene.add(accentLight);

    // Floor grid of tiles
    const grid = 9;
    const spacing = 1.18;
    const tileGeo = new THREE.BoxGeometry(1, 0.28, 1);
    const tileMat = new THREE.MeshStandardMaterial({ color: surface2, roughness: 0.5, metalness: 0.35 });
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
        const mix = surface2.clone().lerp(surface1, (gx + gz) % 2 === 0 ? 0.6 : 0.35);
        tiles.setColorAt(idx, mix);
        positions.push({ x, z, dist, idx });
        idx++;
      }
    }
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;

    // Central hero block (levitating glowing monolith)
    const coreGeo = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: accent.clone().multiplyScalar(0.24),
      emissive: accent,
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.3,
      transparent: true,
      opacity: 0.5,
      clearcoat: 0.7,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 1.55, 0);
    scene.add(core);

    const capGeo = new THREE.BoxGeometry(1.42, 0.2, 1.42);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: accent.clone().lerp(new THREE.Color(FALLBACK.white), 0.45),
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.22,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(0, 2.35, 0);
    scene.add(cap);

    const glowGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const glowMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.2, depthWrite: false });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, -0.04, 0);
    scene.add(glow);

    let frame = 0;
    let running = true;
    const timer = new THREE.Timer();
    timer.connect(document);

    const renderFrame = (t: number) => {
      const pulse = generatingRef.current ? 1 : 0;
      const breathe = Math.sin(t * 0.9) * 0.07;
      const genBoost = pulse ? Math.sin(t * 2.4) * 0.09 + 0.09 : 0;
      core.position.y = 1.55 + breathe + genBoost;
      cap.position.y = 2.35 + breathe + genBoost;
      core.rotation.y = t * 0.18;
      cap.rotation.y = t * 0.18;
      coreMat.emissiveIntensity = 0.65 + (pulse ? 0.4 + Math.sin(t * 3.0) * 0.18 : Math.sin(t * 1.2) * 0.08);
      accentLight.intensity = 3.4 + (pulse ? 1.8 + Math.sin(t * 3.0) * 0.5 : Math.sin(t * 1.0) * 0.35);
      glowMat.opacity = 0.12 + (pulse ? 0.09 : 0.035) + Math.sin(t * 1.5) * 0.02;

      for (const p of positions) {
        const wave = Math.sin(t * 1.2 - p.dist * 0.9) * (pulse ? 0.075 : 0.04);
        const isCenter = p.dist < 0.2;
        dummy.position.set(p.x, -0.2 + (isCenter ? -0.06 : wave), p.z);
        const s = isCenter ? 0.001 : 1;
        dummy.scale.set(s, isCenter ? 0.001 : 1 + Math.max(0, wave) * 0.4, s);
        dummy.updateMatrix();
        tiles.setMatrixAt(p.idx, dummy.matrix);
      }
      tiles.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    };

    const animate = (timestamp?: number) => {
      if (!running) return;
      frame = requestAnimationFrame(animate);
      timer.update(timestamp);
      renderFrame(timer.getElapsed());
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!reduced) {
        running = true;
        animate();
      }
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = entry.contentRect.width || 1;
        const ch = entry.contentRect.height || 1;
        aspect = cw / ch;
        d = getD(aspect);
        camera.left = -d * aspect;
        camera.right = d * aspect;
        camera.top = d;
        camera.bottom = -d;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cw < 640 ? 1.25 : 1.5));
        renderer.setSize(cw, ch);
      }
    });
    ro.observe(mount);
    document.addEventListener('visibilitychange', onVisibility);

    if (reduced) renderFrame(0.8);
    else animate();

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
      timer.dispose();
      tileGeo.dispose();
      tileMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      capGeo.dispose();
      capMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  if (!supported) {
    return (
      <div
        className={`absolute inset-0 pointer-events-none z-0 ${className}`}
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 50% 40%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 72%)',
        }}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className={`absolute inset-0 pointer-events-none z-0 ${className}`}
      aria-hidden="true"
      style={{
        maskImage: 'radial-gradient(ellipse 90% 80% at 50% 55%, black 38%, transparent 92%)',
        WebkitMaskImage: 'radial-gradient(ellipse 90% 80% at 50% 55%, black 38%, transparent 92%)',
      }}
    />
  );
};

export default ChatThreeBackground;
