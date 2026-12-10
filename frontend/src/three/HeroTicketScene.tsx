import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Ticket, Sparkles } from 'lucide-react';
import { useReducedMotion } from '../hooks/useReducedMotion';

function createTicketShape(width: number, height: number, radius: number, notchRadius: number) {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(-hw + radius, -hh);
  shape.lineTo(hw - radius, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + radius);
  shape.lineTo(hw, -notchRadius);
  shape.absarc(hw, 0, notchRadius, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(hw, hh - radius);
  shape.quadraticCurveTo(hw, hh, hw - radius, hh);
  shape.lineTo(-hw + radius, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - radius);
  shape.lineTo(-hw, notchRadius);
  shape.absarc(-hw, 0, notchRadius, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-hw, -hh + radius);
  shape.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

  return shape;
}

function createStarShape(outerRadius: number, innerRadius: number, points = 5) {
  const shape = new THREE.Shape();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function buildTicketMesh({
  bodyColor,
  starColor,
  stripeColor,
  metalness,
  roughness,
}: {
  bodyColor: number;
  starColor: number;
  stripeColor: number;
  metalness: number;
  roughness: number;
}) {
  const group = new THREE.Group();

  const ticketGeo = new THREE.ExtrudeGeometry(createTicketShape(2.9, 1.52, 0.2, 0.2), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  });
  ticketGeo.center();

  const ticketMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness,
    roughness,
  });
  const bodyMesh = new THREE.Mesh(ticketGeo, ticketMat);
  group.add(bodyMesh);

  // Raised center star emblem
  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.36, 0.16, 5), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({
    color: starColor,
    metalness: 0.18,
    roughness: 0.28,
  });
  const starMeshFront = new THREE.Mesh(starGeo, starMat);
  starMeshFront.position.set(-0.22, 0, 0.11);
  group.add(starMeshFront);

  // Perforation stub bar
  const stubGeo = new THREE.BoxGeometry(0.055, 1.05, 0.2);
  const stubMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    roughness: 0.35,
    metalness: 0.15,
  });
  const stubMesh = new THREE.Mesh(stubGeo, stubMat);
  stubMesh.position.set(0.68, 0, 0);
  group.add(stubMesh);

  // Subtle decorative stub lines
  const barGeo = new THREE.BoxGeometry(0.42, 0.1, 0.19);
  const barTop = new THREE.Mesh(barGeo, starMat);
  barTop.position.set(1.02, 0.22, 0.01);
  const barBot = new THREE.Mesh(barGeo, starMat);
  barBot.position.set(1.02, -0.22, 0.01);
  group.add(barTop, barBot);

  return { group, geometries: [ticketGeo, starGeo, stubGeo, barGeo], materials: [ticketMat, starMat, stubMat] };
}

export function HeroTicketScene() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 360;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(0, 0.1, 6.2);

    // Studio clean lighting matching Clean & Fresh bright aesthetic
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff4ec, 2.2);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff8e58, 1.4);
    rimLight.position.set(-4, -2, 3);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x9fb4d4, 1.1, 14);
    fillLight.position.set(-3, 3, 2);
    scene.add(fillLight);

    const stage = new THREE.Group();
    scene.add(stage);

    // Slate Charcoal rear ticket
    const slateTicket = buildTicketMesh({
      bodyColor: 0x2b3240,
      starColor: 0x9aa4b4,
      stripeColor: 0x454f62,
      metalness: 0.3,
      roughness: 0.42,
    });
    slateTicket.group.position.set(0.35, -0.35, -0.55);
    slateTicket.group.rotation.set(0.18, -0.36, -0.22);
    stage.add(slateTicket.group);

    // Signature Coral Orange front ticket
    const coralTicket = buildTicketMesh({
      bodyColor: 0xff6e2e,
      starColor: 0xfff8f4,
      stripeColor: 0xff9d72,
      metalness: 0.16,
      roughness: 0.28,
    });
    coralTicket.group.position.set(-0.22, 0.26, 0.42);
    coralTicket.group.rotation.set(-0.14, 0.28, 0.18);
    stage.add(coralTicket.group);

    // Minimal glassmorphism floating orbs & accent diamond
    const orbGeo = new THREE.SphereGeometry(0.18, 24, 24);
    const orbMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.65,
      transparent: true,
      opacity: 0.85,
    });
    const orb1 = new THREE.Mesh(orbGeo, orbMat);
    orb1.position.set(-2.05, 1.15, 0.4);
    const orb2 = new THREE.Mesh(orbGeo, orbMat);
    orb2.scale.setScalar(0.65);
    orb2.position.set(1.95, -1.05, 0.5);

    const diamondGeo = new THREE.OctahedronGeometry(0.16, 0);
    const diamondMat = new THREE.MeshStandardMaterial({
      color: 0xff6e2e,
      roughness: 0.25,
      metalness: 0.25,
    });
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.position.set(1.85, 1.12, -0.2);

    stage.add(orb1, orb2, diamond);

    // Interactive pointer parallax
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime();

      if (!reducedMotion) {
        pointer.x += (pointer.targetX - pointer.x) * 0.06;
        pointer.y += (pointer.targetY - pointer.y) * 0.06;

        stage.rotation.y = pointer.x * 0.28 + Math.sin(elapsed * 0.55) * 0.1;
        stage.rotation.x = -pointer.y * 0.18 + Math.cos(elapsed * 0.45) * 0.05;

        coralTicket.group.position.y = 0.26 + Math.sin(elapsed * 1.4) * 0.08;
        slateTicket.group.position.y = -0.35 + Math.cos(elapsed * 1.15) * 0.07;

        orb1.position.y = 1.15 + Math.sin(elapsed * 1.8) * 0.1;
        orb2.position.y = -1.05 + Math.cos(elapsed * 1.6) * 0.08;
        diamond.rotation.y = elapsed * 0.9;
        diamond.rotation.z = elapsed * 0.5;
      }

      renderer.render(scene, camera);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);

      [
        ...slateTicket.geometries,
        ...coralTicket.geometries,
        orbGeo,
        diamondGeo,
      ].forEach((geo) => geo.dispose());

      [
        ...slateTicket.materials,
        ...coralTicket.materials,
        orbMat,
        diamondMat,
      ].forEach((mat) => mat.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  if (webglUnavailable) {
    return (
      <div className="glass-panel relative flex h-80 w-full items-center justify-center rounded-3xl p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <Ticket className="h-8 w-8" />
          </div>
          <p className="font-semibold text-[var(--color-ink-primary)]">
            Instant Verified Tickets
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Concerts, Sports, Theatre &amp; Conferences
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[320px] w-full sm:h-[380px] lg:h-[420px]">
      {/* Soft clean radial backdrop matching Clean & Fresh glass aesthetics */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-gradient-to-tr from-[rgba(255,110,46,0.16)] via-[rgba(255,255,255,0.6)] to-[rgba(61,69,82,0.12)] blur-2xl"
      />
      <div
        ref={containerRef}
        aria-label="Interactive 3D Eventix ticket showcase"
        role="img"
        className="relative h-full w-full cursor-grab active:cursor-grabbing"
      />
      {/* Subtle minimal glassmorphic status pill */}
      <div className="glass-panel pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
        <span>Move cursor to inspect 3D pass</span>
      </div>
    </div>
  );
}
