"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { tr } from "@/lib/i18n";
import { gestureStrength, hatTip, type Gesture, type GestureKind } from "./avatar-gestures";
import { buildTreasurer, HAT_REST } from "./avatar-model";
import { getTheme, useTheme, type Theme } from "@/components/layout/Theme";

export type AvatarMood = "idle" | "thinking" | "talking";

/**
 * Tesorero animado en 3D (three.js). El modelo está en avatar-model.ts; acá van la escena, las luces y la animación.
 * Respira, parpadea, sigue el mouse con la mirada, mueve la boca al hablar y se le ilumina el monóculo al pensar.
 * Además hace gestos: saluda con la galera, festeja (brazos arriba y monedas) y se pone serio.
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
  const theme = useTheme();
  const paintRef = useRef<((theme: Theme) => void) | null>(null);
  useEffect(() => paintRef.current?.(theme), [theme]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0.36, 8.2);

    // Luces: principal cálida con sombras, relleno suave y contraluz (violeta o dorado) que lo separa del fondo.
    scene.add(new THREE.HemisphereLight(0xf3efff, 0x2a2433, 1.15));
    const key = new THREE.DirectionalLight(0xfff0de, 2.3);
    key.position.set(2.2, 3.4, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -2.6;
    key.shadow.camera.right = key.shadow.camera.top = 2.6;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.05;
    key.shadow.radius = 5;
    scene.add(key);
    const rims: THREE.DirectionalLight[] = [];
    for (const [x, y, power] of [[-3.5, 1.8, 4.2], [3.5, 1.2, 2.6]]) {
      const rim = new THREE.DirectionalLight(0x8f6bff, power);
      rim.position.set(x, y, -2.6);
      scene.add(rim);
      rims.push(rim);
    }

    const model = buildTreasurer();
    const { root, body, head, waves, eyes, brows, mustache, mouth, teeth, lips, hat, arms, coins } = model;
    scene.add(root);
    paintRef.current = (next) => {
      model.paint(next);
      for (const rim of rims) rim.color.setHex(next === "dark" ? 0xe0b565 : 0x8f6bff);
    };
    paintRef.current(getTheme());
    for (const c of coins) scene.add(c.mesh);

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
    const startedAt = performance.now();
    let nextBlink = 1.5;
    let blinkT = -1;
    let mouthOpen = 0;
    let glow = 0;
    const glance = new THREE.Vector2(); // miraditas en reposo
    let nextGlance = 2.5;
    let raf = 0;
    const look = new THREE.Vector2();
    const gazeAt = new THREE.Vector2();
    const goal = new THREE.Vector2();
    const hand = new THREE.Vector3();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let playing: { kind: GestureKind; id: number; start: number } | null = null;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = (performance.now() - startedAt) / 1000;
      const m = moodRef.current;
      const still = reducedMotion.matches;
      const wobble = (x: number) => (still ? 0 : Math.sin(x));

      // gesto en curso: cada uno vale de 0 a 1
      const g = gestureRef.current;
      if (g && g.id !== playing?.id) playing = { ...g, start: t };
      const strength = (kind: GestureKind) => (playing?.kind === kind ? gestureStrength(kind, t - playing.start, still) : 0);
      const party = strength("celebrate");
      const serious = strength("serious");

      const tip = playing?.kind === "wave" ? hatTip(t - playing.start, still) : { reach: 0, lift: 0 };

      // respiración y balanceo (saltitos cuando festeja)
      root.position.y = wobble(t * 1.6) * 0.04 + Math.abs(wobble(t * 7)) * 0.12 * party;
      root.position.x = -tip.reach * 0.3; // le hace lugar a la galera
      body.scale.y = 1 + wobble(t * 1.6) * 0.01;

      // mirada: mouse en reposo o hablando, arriba al costado cuando piensa; cada tanto, una miradita
      if (t > nextGlance) {
        if (glance.lengthSq() > 0) glance.set(0, 0);
        else glance.set(Math.random() * 1.2 - 0.6, Math.random() * 0.6 - 0.2);
        nextGlance = t + (glance.lengthSq() > 0 ? 0.7 + Math.random() : 1.8 + Math.random() * 3);
      }
      if (m === "thinking") goal.set(0.6, 0.6);
      else if (still) goal.set(0, 0);
      else goal.copy(target);
      look.lerp(goal, still ? 1 : 0.08);
      gazeAt.lerp(still || m === "thinking" ? goal : goal.add(glance).clampScalar(-1.3, 1.3), still ? 1 : 0.22);
      head.rotation.y = look.x * 0.35;
      head.rotation.x = -look.y * 0.16 + (m === "talking" ? wobble(t * 7) * 0.025 : 0) + serious * 0.09 + tip.lift * 0.1;
      head.rotation.z = (m === "thinking" ? wobble(t * 2) * 0.04 + 0.07 : wobble(t * 0.8) * 0.02) + tip.lift * 0.07 + wobble(t * 7) * 0.06 * party;

      // parpadeo: el párpado baja; serio, queda a media asta
      if (!still && t > nextBlink && blinkT < 0) blinkT = t;
      let shut = 0;
      if (blinkT >= 0) {
        const p = (t - blinkT) / 0.18;
        shut = p < 1 ? 1 - Math.abs(1 - 2 * p) : 0;
        if (p >= 1) {
          blinkT = -1;
          nextBlink = t + 2 + Math.random() * 3;
        }
      }
      const joy = Math.max(tip.lift, party);
      const rest = -0.72 - joy * 0.12 + serious * 0.34;
      for (const e of eyes) {
        e.gaze.position.set(gazeAt.x * 0.05, gazeAt.y * 0.045, 0);
        e.lid.rotation.x = rest + (1.15 - rest) * shut;
      }

      // cejas: suben al pensar, saludar o festejar; bajan y se fruncen cuando está serio
      const lift = Math.max(m === "thinking" ? 0.06 : m === "talking" ? 0.02 + Math.max(0, wobble(t * 3.1)) * 0.04 : 0, joy * 0.07) * (1 - serious) - serious * 0.07;
      for (const { group, side } of brows) {
        group.position.y = 0.42 + lift + (m === "thinking" && side > 0 ? 0.03 : 0);
        group.rotation.z = side * (serious * 0.42 - 0.06 - joy * 0.08);
      }

      // boca: "habla" con una mezcla de senos (sílabas); cerrada, media sonrisa
      const talk =
        m !== "talking" ? 0 : still ? 0.2 : Math.max(0, 0.55 * Math.sin(t * 13) + 0.35 * Math.sin(t * 7.3 + 1) + 0.25 * Math.sin(t * 21));
      const smile = Math.max(tip.lift * 0.7, party);
      mouthOpen += (Math.max(talk, smile * 0.45) - mouthOpen) * (still ? 1 : 0.35);
      const open = mouthOpen > 0.06;
      mouth.visible = open;
      lips.visible = !open;
      lips.scale.y = 1 - serious * 1.5; // en negativo, la sonrisa se da vuelta
      mouth.scale.set(1.1 - mouthOpen * 0.25 + smile * 0.4 - serious * 0.2, 0.12 + mouthOpen * 0.75, 0.4);
      mouth.position.y = -0.5 - mouthOpen * 0.06;
      teeth.visible = mouthOpen > 0.15;
      teeth.position.y = -0.46 - smile * 0.035;
      mustache.position.y = mouthOpen * 0.02;
      mustache.rotation.z = m === "talking" ? wobble(t * 6.3) * 0.015 : 0;

      // monóculo
      glow += ((m === "thinking" ? 1 : 0) - glow) * (still ? 1 : 0.1);
      model.setGlow(glow, still ? 0 : t);

      // galera: salta cuando festeja y acompaña a la mano cuando saluda
      const bob = wobble(t * 5) * 0.05 * tip.lift;
      hat.position.set(HAT_REST.x + tip.lift * 0.66, HAT_REST.y + tip.lift * 0.42 + bob + Math.abs(wobble(t * 7 - 0.5)) * 0.1 * party, HAT_REST.z + tip.lift * 0.25);
      waves.visible = tip.lift > 0.1;
      waves.scale.y = 0.85 + tip.lift * 0.15;
      hat.rotation.z = model.hatTilt - tip.lift * 0.42;

      // brazos: uno para la galera, los dos para festejar
      for (const { arm, side } of arms) {
        const greet = side > 0 ? tip.reach : 0;
        const up = Math.max(party, greet);
        arm.visible = up > 0.01;
        if (!arm.visible) continue;
        if (greet > party) {
          // la palma va al borde del ala
          hand.set(0.98, 0.0, 0.3).applyEuler(hat.rotation).add(hat.position).applyEuler(head.rotation).add(head.position);
          arm.position.set(1.35 + (hand.x - 1.35) * greet, -2.6 + (hand.y + 2.6) * greet, 0.75 + (hand.z - 0.75) * greet);
          arm.rotation.z = 0.12 - tip.lift * 0.3;
        } else {
          arm.position.set(side * 1.32, -2.4 + party * 2.35 + wobble(t * 8 + side) * 0.05 * party, 0.8);
          arm.rotation.z = -side * 0.1 + wobble(t * 8 + side) * 0.1 * party;
        }
      }
      for (const c of coins) {
        c.mesh.visible = party > 0.01 && !still;
        if (!c.mesh.visible) continue;
        const fall = (t * 0.55 + c.offset) % 1;
        c.mesh.position.set(c.x + Math.sin(t * 2 + c.offset * 9) * 0.06, 2.45 - fall * 4.5, 1.1);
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
      paintRef.current = null;
      model.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className={className} aria-label={tr("TesorerIA, tu tesorero con IA")} role="img" />;
}
