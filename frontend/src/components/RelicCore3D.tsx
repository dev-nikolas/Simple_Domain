/**
 * Simple Domain — Núcleo 3D Ligero RELIC (Three.js + Cleanup WebGL estricto)
 * Se pausa cuando no es visible y se desactiva bajo prefers-reduced-motion.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface RelicCore3DProps {
  size?: number;
}

export const RelicCore3D: React.FC<RelicCore3DProps> = ({ size = 84 }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hasWebGLError, setHasWebGLError] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.IcosahedronGeometry | null = null;
    let material: THREE.MeshBasicMaterial | null = null;
    let rafId = 0;
    let isVisible = true;

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.z = 3.1;

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(size, size);
      container.appendChild(renderer.domElement);

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        setHasWebGLError(true);
      });

      geometry = new THREE.IcosahedronGeometry(1.05, 1);
      material = new THREE.MeshBasicMaterial({
        color: 0xff1f3d,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);

      const observer = new IntersectionObserver(
        ([entry]) => {
          isVisible = Boolean(entry?.isIntersecting);
        },
        { threshold: 0.1 }
      );
      observer.observe(container);

      const animate = () => {
        rafId = requestAnimationFrame(animate);
        if (!isVisible || document.hidden || !renderer) return;
        mesh.rotation.y += 0.006;
        mesh.rotation.x += 0.003;
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
        if (geometry) geometry.dispose();
        if (material) material.dispose();
        if (renderer) {
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        }
      };
    } catch (err) {
      console.warn('[RelicCore3D] WebGL no soportado o error:', err);
      setHasWebGLError(true);
    }
  }, [size]);

  if (hasWebGLError) {
    return (
      <div style={{ width: size, height: size }} className="relative flex items-center justify-center">
        <img src="/relic_mark.svg" alt="RELIC" className="w-12 h-12 drop-shadow-[0_0_12px_rgba(255,31,61,0.5)]" />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center"
      aria-hidden="true"
    />
  );
};

export default RelicCore3D;
