"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { tr } from "@/lib/i18n";
import { gestureStrength, type Gesture, type GestureKind } from "./avatar-gestures";

export type AvatarMood = "idle" | "thinking" | "talking";

/**
 * Tesorero animado en 3D (three.js, geometría procedural, sin assets externos).
 * Respira, parpadea, sigue el mouse con la mirada y mueve la boca mientras `mood === "talking"`.
 * Además hace gestos: saluda, festeja (brazos arriba y monedas) y se pone serio.
 * Con "reducir movimiento" activado en el sistema, solo cambia la pose y la expresión.
 */
export function TreasurerAvatar({ mood, gesture = null, className }: { mood: AvatarMood; gesture?: Gesture | null; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const moodRef = useRef<AvatarMood>(mood);
  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);
  const gestureRef = useRef<Gesture | null>(gesture);
  useEffect(() => {
    gestureRef.current = gesture;
  }, [gesture]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0.15, 7.2);

    // Luces: key cálida, relleno lavanda y contraluz violeta.
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1b1f, 1.1));
    const key = new THREE.DirectionalLight(0xfff1e0, 2.2);
    key.position.set(2.5, 3, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xc9d2e0, 2.5);
    rim.position.set(-3, 1.5, -2.5);
    scene.add(rim);

    const mat = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const skin = mat(0xf2c6a0, 0.55);
    // Pelo con gel: oscuro y brillante (clearcoat)
    const hair = new THREE.MeshPhysicalMaterial({ color: 0x2b2220, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
    const shine = new THREE.MeshPhysicalMaterial({ color: 0x5a4a44, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    const stache = new THREE.MeshPhysicalMaterial({ color: 0x3a2e2a, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0x8a7468) });
    const white = mat(0xffffff, 0.3);
    const dark = mat(0x1c1426, 0.4);
    const suit = mat(0x16171a, 0.6);
    const violet = mat(0xaeb4be, 0.3, 0.2);
    violet.emissive.setHex(0x2e3238); // que el plateado se vea aun de frente // moño plateado
    const gold = mat(0xd5d9e0, 0.25, 0.35); // moneda plateada
    const mouthMat = mat(0x6b1d2e, 0.6);

    const root = new THREE.Group();
    scene.add(root);

    // ── Cuerpo (hombros con saco, camisa y moño)
    const body = new THREE.Group();
    body.position.y = -1.95;
    root.add(body);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 0.6, 8, 24), suit);
    torso.scale.set(1.25, 0.9, 0.75);
    body.add(torso);
    const shirt = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 24), white);
    shirt.rotation.z = Math.PI;
    shirt.position.set(0, 0.55, 0.62);
    shirt.scale.z = 0.35;
    body.add(shirt);
    // Cuello de camisa: dos puntas blancas
    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 3), white);
      tip.scale.z = 0.3;
      tip.rotation.z = Math.PI + sx * 0.55;
      tip.position.set(sx * 0.17, 0.86, 0.72);
      body.add(tip);
    }
    // Moño: alas con forma (moño de verdad, con bisel) y nudo
    const wing = new THREE.Shape();
    wing.moveTo(0, -0.06);
    wing.bezierCurveTo(0.1, -0.08, 0.2, -0.17, 0.3, -0.15);
    wing.bezierCurveTo(0.36, -0.1, 0.36, 0.1, 0.3, 0.15);
    wing.bezierCurveTo(0.2, 0.17, 0.1, 0.08, 0, 0.06);
    wing.lineTo(0, -0.06);
    const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 4, curveSegments: 16 });
    const bowR = new THREE.Mesh(wingGeo, violet);
    bowR.position.set(0.03, 0.95, 0.72);
    bowR.rotation.y = -0.12;
    const bowL = new THREE.Mesh(wingGeo, violet);
    bowL.scale.x = -1;
    bowL.position.set(-0.03, 0.95, 0.72);
    bowL.rotation.y = 0.12;
    const knot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.06, 6, 12), violet);
    knot.scale.z = 0.8;
    knot.position.set(0, 0.95, 0.79);
    body.add(bowL, bowR, knot);
    // Pin dorado con "$" estilizado (una moneda)
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 24), gold);
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0.62, 0.55, 0.62);
    body.add(coin);

    // ── Cabeza
    const head = new THREE.Group();
    head.position.y = 0.15;
    root.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 48), skin);
    skull.scale.set(0.95, 1.05, 0.92);
    head.add(skull);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.6, 24), skin);
    neck.position.y = -1.05;
    head.add(neck);
    for (const x of [-0.93, 0.93]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 24), skin);
      ear.scale.set(0.5, 1, 0.7);
      ear.position.set(x, 0.02, 0);
      head.add(ear);
    }
    // Pelo: casquete con raya al costado
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.02, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42), hair);
    cap.scale.set(0.97, 1.07, 0.95);
    cap.rotation.x = -0.25;
    head.add(cap);
    // Jopo peinado para atrás con gel + surcos del peine
    for (const x of [-0.45, -0.27, -0.09, 0.09, 0.27, 0.45]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const a = 0.5 - (k / 16) * 1.1; // de la frente hacia la nuca
        const r = Math.sqrt(Math.max(0.0001, 1.045 * 1.045 - x * x));
        pts.push(new THREE.Vector3(x, r * Math.cos(a) * 1.06, r * Math.sin(a) * 0.95 - 0.02));
      }
      const groove = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.012, 6), shine);
      head.add(groove);
    }

    // Ojos (blanco + pupila) con párpado = escala en Y
    const eyes: { group: THREE.Group; pupil: THREE.Mesh }[] = [];
    for (const x of [-0.33, 0.33]) {
      const g = new THREE.Group();
      g.position.set(x, 0.12, 0.8);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 24), white);
      ball.scale.z = 0.6;
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 20), dark);
      pupil.position.z = 0.08;
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 12), white);
      shine.position.set(0.03, 0.03, 0.06);
      pupil.add(shine);
      g.add(ball, pupil);
      head.add(g);
      eyes.push({ group: g, pupil });
    }
    // Anteojos redondos
    for (const x of [-0.33, 0.33]) {
      const rimG = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 12, 40), dark);
      rimG.position.set(x, 0.12, 0.9);
      head.add(rimG);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), dark);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.16, 0.93);
    head.add(bridge);

    // Cejas
    const brows: THREE.Mesh[] = [];
    for (const x of [-0.33, 0.33]) {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.22, 4, 8), hair);
      b.rotation.z = Math.PI / 2 + (x < 0 ? -0.12 : 0.12);
      b.position.set(x, 0.46, 0.84);
      head.add(b);
      brows.push(b);
    }

    // Nariz, cachetes, bigote y boca
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 24), skin);
    nose.scale.set(0.9, 1, 1.1);
    nose.position.set(0, -0.08, 0.95);
    head.add(nose);
    for (const x of [-0.52, 0.52]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), mat(0xf0a3a0, 0.8));
      cheek.scale.set(1, 0.6, 0.3);
      cheek.position.set(x, -0.18, 0.76);
      head.add(cheek);
    }
    // Bigote de magnate: dos mechones tupidos
    const mustache = new THREE.Group();
    for (const s of [-1, 1]) {
      const lobe = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.24, 8, 16), stache);
      lobe.rotation.z = Math.PI / 2 - s * 0.18;
      lobe.rotation.y = s * 0.35;
      lobe.position.set(s * 0.2, -0.29, 0.9);
      mustache.add(lobe);
    }
    head.add(mustache);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), mouthMat);
    mouth.scale.set(1.1, 0.12, 0.4);
    mouth.position.set(0, -0.47, 0.86);
    head.add(mouth);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.02), white);
    teeth.position.set(0, -0.43, 0.92);
    head.add(teeth);

    // ── Brazos: escondidos abajo hasta que saluda o festeja
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.65, 8, 20), suit);
      sleeve.position.y = 0.2;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.14, 20), white);
      cuff.position.y = 0.72;
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 24), skin);
      palm.scale.set(1, 1.05, 0.55);
      palm.position.y = 0.95;
      arm.add(sleeve, cuff, palm);
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.16, 6, 10), skin);
        const spread = (i - 1.5) * 0.17;
        finger.position.set(Math.sin(spread) * 0.5, 1.2 - Math.abs(i - 1.5) * 0.025, 0);
        finger.rotation.z = -spread;
        arm.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.12, 6, 10), skin);
      thumb.position.set(-side * 0.2, 1.0, 0.02);
      thumb.rotation.z = side * 0.9;
      arm.add(thumb);
      arm.visible = false;
      root.add(arm);
      return { arm, side };
    });

    // Monedas que caen cuando festeja
    const confettiMat = mat(0xf2c94c, 0.3, 0.45);
    const coinGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.025, 20);
    const coins = Array.from({ length: 16 }, (_, i) => {
      const mesh = new THREE.Mesh(coinGeo, confettiMat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, x: -1.45 + (2.9 * ((i * 7) % 16)) / 15, offset: ((i * 5) % 16) / 16, spin: 3 + (i % 4) };
    });

    // ── Interacción: mirar el mouse
    const target = new THREE.Vector2(0, 0);
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
      target.clampScalar(-1.5, 1.5);
    };
    window.addEventListener("pointermove", onMove);

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // ── Animación
    const clock = new THREE.Clock();
    let nextBlink = 1.5;
    let blinkT = -1;
    let mouthOpen = 0;
    let raf = 0;
    const look = new THREE.Vector2();
    const ahead = new THREE.Vector2(0, 0);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let playing: { kind: GestureKind; id: number; start: number } | null = null;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      const m = moodRef.current;
      const still = reducedMotion.matches;
      const wobble = (x: number) => (still ? 0 : Math.sin(x));

      // gesto en curso: cada uno vale de 0 a 1
      const g = gestureRef.current;
      if (g && g.id !== playing?.id) playing = { ...g, start: t };
      const strength = (kind: GestureKind) => (playing?.kind === kind ? gestureStrength(kind, t - playing.start, still) : 0);
      const wave = strength("wave");
      const party = strength("celebrate");
      const serious = strength("serious");

      // respiración y balanceo (saltitos cuando festeja)
      root.position.y = wobble(t * 1.6) * 0.04 + Math.abs(wobble(t * 7)) * 0.12 * party;
      root.position.x = -wave * 0.16; // le hace lugar a la mano
      body.scale.y = 1 + wobble(t * 1.6) * 0.01;

      // mirada: mouse en idle/talking, arriba al costado cuando piensa
      const goal = m === "thinking" ? new THREE.Vector2(0.6, 0.7) : still ? ahead : target;
      look.lerp(goal, still ? 1 : 0.08);
      head.rotation.y = look.x * 0.35;
      head.rotation.x = -look.y * 0.18 + (m === "talking" ? wobble(t * 7) * 0.025 : 0) + serious * 0.09;
      head.rotation.z = (m === "thinking" ? wobble(t * 2) * 0.05 + 0.08 : wobble(t * 0.8) * 0.02) + wave * 0.07 + wobble(t * 7) * 0.06 * party;
      for (const e of eyes) {
        e.pupil.position.x = look.x * 0.05;
        e.pupil.position.y = look.y * 0.05;
      }

      // parpadeo (serio: ojos un poco entrecerrados)
      if (!still && t > nextBlink && blinkT < 0) blinkT = t;
      let lid = 1;
      if (blinkT >= 0) {
        const p = (t - blinkT) / 0.16;
        lid = p < 1 ? Math.abs(1 - 2 * p) : 1;
        if (p >= 1) {
          blinkT = -1;
          nextBlink = t + 2 + Math.random() * 3;
        }
      }
      for (const e of eyes) e.group.scale.y = Math.max(0.08, lid * (1 - serious * 0.22));

      // cejas: suben al pensar, saludar o festejar; bajan y se fruncen cuando está serio
      const browLift =
        Math.max(m === "thinking" ? 0.08 : m === "talking" ? 0.03 + Math.max(0, wobble(t * 3.1)) * 0.04 : 0, wave * 0.07, party * 0.08) * (1 - serious) -
        serious * 0.06;
      brows.forEach((b, i) => {
        b.position.y = 0.46 + browLift;
        b.rotation.z = Math.PI / 2 + (i === 0 ? -1 : 1) * (0.12 + serious * 0.3 - Math.max(wave, party) * 0.2);
      });

      // boca: "habla" con una mezcla de senos (sílabas); sonríe cuando saluda o festeja
      const talk =
        m !== "talking" ? 0 : still ? 0.2 : Math.max(0, 0.55 * Math.sin(t * 13) + 0.35 * Math.sin(t * 7.3 + 1) + 0.25 * Math.sin(t * 21));
      const smile = Math.max(wave * 0.7, party);
      mouthOpen += (Math.max(talk, smile * 0.45) - mouthOpen) * 0.35;
      mouth.scale.y = 0.12 + mouthOpen * 0.75;
      mouth.scale.x = 1.1 - mouthOpen * 0.25 + smile * 0.4 - serious * 0.2;
      mouth.position.y = -0.47 - mouthOpen * 0.06;
      teeth.visible = mouthOpen > 0.15;
      teeth.position.y = -0.43 - smile * 0.035;
      mustache.position.y = mouthOpen * 0.02;

      // brazos: uno para saludar, los dos para festejar
      for (const { arm, side } of arms) {
        const up = Math.max(party, side > 0 ? wave : 0);
        arm.visible = up > 0.01;
        arm.position.set(side * 1.07, -2.9 + up * 1.65, 0.95);
        arm.rotation.z = -side * 0.06 + wobble(t * 9) * 0.16 * (side > 0 ? wave : 0) + wobble(t * 8 + side) * 0.1 * party;
      }
      for (const c of coins) {
        c.mesh.visible = party > 0.01 && !still;
        if (!c.mesh.visible) continue;
        const fall = (t * 0.55 + c.offset) % 1;
        c.mesh.position.set(c.x + Math.sin(t * 2 + c.offset * 9) * 0.06, 2.1 - fall * 4, 1.1);
        c.mesh.rotation.set(t * c.spin, 0, t * 2 + c.offset * 6);
        c.mesh.scale.setScalar(party);
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      for (const mm of [skin, hair, shine, stache, white, dark, suit, violet, gold, mouthMat, confettiMat]) mm.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className={className} aria-label={tr("TesorerIA, tu tesorero con IA")} role="img" />;
}
