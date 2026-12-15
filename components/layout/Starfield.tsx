"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { useTheme } from "./Theme";

/** Cielo del modo oscuro. El informe es para imprimir y va siempre en blanco: ahí no aparece. */
export function Starfield() {
  return (
    <Suspense fallback={null}>
      <NightSky />
    </Suspense>
  );
}

function NightSky() {
  const dark = useTheme() === "dark";
  const path = usePathname();
  return dark && path !== "/informe" ? <Sky /> : null;
}

interface Star {
  x: number; // 0 a 1
  y: number;
  size: number;
  depth: number; // las más cercanas se corren más con el mouse
  speed: number;
  phase: number;
  gold: boolean;
}

/**
 * Estrellas que titilan, se corren apenas con el mouse y, cada tanto, una fugaz. Va detrás de todo y no recibe clics.
 * Dibuja a 30 cuadros por segundo, se detiene si la pestaña no está a la vista y queda quieto con "reducir movimiento".
 */
function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = { x: 0, y: 0 };
    const drift = { x: 0, y: 0 };
    let shot: { start: number; x: number; y: number; angle: number } | null = null;
    let nextShot = performance.now() / 1000 + 3;
    let raf = 0;
    let lastFrame = 0;

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const twinkle = reduced.matches ? 0.75 : 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
        const x = s.x * w + drift.x * s.depth * 14;
        const y = s.y * h + drift.y * s.depth * 14;
        ctx.globalAlpha = twinkle * (0.3 + s.depth * 0.6);
        ctx.fillStyle = s.gold ? "#e6c67e" : "#f6f1e4";
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();
        // Las más grandes llevan un destello en cruz.
        if (s.size > 1.25) {
          ctx.globalAlpha *= 0.45;
          const r = s.size * (3 + twinkle * 2.5);
          ctx.fillRect(x - r, y - 0.35, r * 2, 0.7);
          ctx.fillRect(x - 0.35, y - r, 0.7, r * 2);
        }
      }
      if (shot) {
        const p = (t - shot.start) / 0.9;
        if (p >= 1) shot = null;
        else {
          const head = { x: shot.x + Math.cos(shot.angle) * p * 420, y: shot.y + Math.sin(shot.angle) * p * 420 };
          const tail = { x: head.x - Math.cos(shot.angle) * 130, y: head.y - Math.sin(shot.angle) * 130 };
          const trail = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
          trail.addColorStop(0, "rgba(255, 236, 190, 0.95)");
          trail.addColorStop(1, "rgba(212, 175, 97, 0)");
          ctx.globalAlpha = Math.sin(p * Math.PI);
          ctx.strokeStyle = trail;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(head.x, head.y);
          ctx.lineTo(tail.x, tail.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(220, Math.round((w * h) / 6500));
      if (stars.length !== count) {
        stars = Array.from({ length: count }, () => {
          const depth = Math.random();
          return {
            x: Math.random(),
            y: Math.random(),
            size: 0.4 + depth * depth * 1.2,
            depth,
            speed: 0.5 + Math.random() * 1.6,
            phase: Math.random() * Math.PI * 2,
            gold: Math.random() < 0.45,
          };
        });
      }
      draw(performance.now() / 1000);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastFrame < 33) return;
      lastFrame = now;
      const t = now / 1000;
      drift.x += (mouse.x - drift.x) * 0.06;
      drift.y += (mouse.y - drift.y) * 0.06;
      if (!shot && t > nextShot) {
        shot = { start: t, x: w * (0.3 + Math.random() * 0.6), y: h * Math.random() * 0.35, angle: Math.PI * (0.72 + Math.random() * 0.14) };
        nextShot = t + 8 + Math.random() * 9;
      }
      draw(t);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (reduced.matches || document.hidden) draw(performance.now() / 1000);
      else raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      mouse.x = 0.5 - e.clientX / w;
      mouse.y = 0.5 - e.clientY / h;
    };

    resize();
    play();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    document.addEventListener("visibilitychange", play);
    reduced.addEventListener("change", play);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", play);
      reduced.removeEventListener("change", play);
    };
  }, []);

  return <canvas ref={ref} aria-hidden data-sky className="pointer-events-none fixed inset-0 -z-10 size-full print:hidden" />;
}
