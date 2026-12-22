"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Real 3D concept constellation: six gold concept nodes (one per real
 * SkillPath concept) joined by a glowing path, slowly rotating and
 * leaning toward the pointer. Decorative only (aria-hidden by parent).
 * Pauses off-screen / hidden tab, caps pixel ratio, honours
 * prefers-reduced-motion with a single static frame, and renders
 * nothing if WebGL is unavailable (CSS fallback stays visible).
 */
const CONCEPT_NODES = 6;

export default function ConceptConstellationCanvas() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return; // WebGL unavailable — static CSS fallback remains.
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.6, 9.5);

    const group = new THREE.Group();
    scene.add(group);

    // Six concept nodes along a rising 3D path.
    const positions: THREE.Vector3[] = [];
    for (let i = 0; i < CONCEPT_NODES; i += 1) {
      const t = i / (CONCEPT_NODES - 1);
      positions.push(new THREE.Vector3(
        -3.4 + t * 6.8,
        -1.7 + t * 3.4 + Math.sin(t * Math.PI * 1.6) * 0.55,
        Math.cos(t * Math.PI * 1.8) * 1.15,
      ));
    }
    const curve = new THREE.CatmullRomCurve3(positions);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 120, 0.022, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xe8b96a, transparent: true, opacity: 0.75 }),
    );
    group.add(tube);

    const nodeGeo = new THREE.IcosahedronGeometry(0.21, 1);
    const haloGeo = new THREE.SphereGeometry(0.42, 24, 24);
    const nodes: THREE.Mesh[] = [];
    positions.forEach((pos, i) => {
      const node = new THREE.Mesh(
        nodeGeo,
        new THREE.MeshStandardMaterial({
          color: 0xe8b96a, emissive: 0x8a5f1e, emissiveIntensity: 0.9,
          metalness: 0.65, roughness: 0.25, flatShading: true,
        }),
      );
      node.position.copy(pos);
      node.userData.phase = i * 0.9;
      group.add(node);
      nodes.push(node);
      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({ color: 0xe8b96a, transparent: true, opacity: 0.09, depthWrite: false }),
      );
      halo.position.copy(pos);
      group.add(halo);
    });

    // Ambient dust of small points for depth.
    const dustCount = 260;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      dustPos[i * 3] = (Math.random() - 0.5) * 11;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 7;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
      color: 0xf5f2ea, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false,
    }));
    group.add(dust);

    // Wireframe orbit rings for the advanced feel.
    const ringMat = new THREE.LineBasicMaterial({ color: 0xe8b96a, transparent: true, opacity: 0.22 });
    [3.1, 3.9].forEach((radius, i) => {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 90; s += 1) {
        const a = (s / 90) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.42, Math.sin(a) * 0.7));
      }
      const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
      ring.rotation.set(0.5 + i * 0.35, 0.2 * i, -0.35);
      group.add(ring);
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.PointLight(0xe8b96a, 60, 30);
    key.position.set(4, 4, 5);
    scene.add(key);
    const rim = new THREE.PointLight(0x78a0dc, 26, 30);
    rim.position.set(-5, -2, 4);
    scene.add(rim);

    let pointerX = 0;
    let pointerY = 0;
    // Smoothed lean values, lerped toward the pointer each frame so the
    // scene visibly swings as the mouse crosses the hero.
    let leanX = 0;
    let leanY = 0;
    function onPointer(event: PointerEvent) {
      pointerX = (event.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (event.clientY / window.innerHeight - 0.5) * 2;
    }
    if (!reduceMotion) window.addEventListener("pointermove", onPointer, { passive: true });

    const mountEl: HTMLDivElement = mount;
    function resize() {
      const w = mountEl.clientWidth || 1;
      const h = mountEl.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    function frame() {
      const t = clock.getElapsedTime();
      leanX += (pointerX - leanX) * 0.06;
      leanY += (pointerY - leanY) * 0.06;
      group.rotation.y = Math.sin(t * 0.16) * 0.34 + leanX * 0.5;
      group.rotation.x = Math.cos(t * 0.13) * 0.10 - leanY * 0.3;
      group.position.x = leanX * 0.45;
      group.position.y = Math.sin(t * 0.55) * 0.14 - leanY * 0.22;
      nodes.forEach((node) => {
        const s = 1 + Math.sin(t * 1.7 + node.userData.phase) * 0.16;
        node.scale.setScalar(s);
        node.rotation.y = t * 0.7 + node.userData.phase;
        node.rotation.x = t * 0.45;
      });
      dust.rotation.y = t * 0.02;
      renderer.render(scene, camera);
      if (!reduceMotion && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    frame(); // one static frame even for reduced motion

    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible && !reduceMotion) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    }, { threshold: 0.02 });
    io.observe(mount);
    function onVisibility() {
      if (!document.hidden && visible && !reduceMotion) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose?.();
      });
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0" aria-hidden="true" />;
}
