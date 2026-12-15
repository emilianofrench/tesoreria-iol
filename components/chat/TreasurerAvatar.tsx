"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { Icon } from "@/components/layout/icons";
import { cn } from "@/lib/cn";
import { tr } from "@/lib/i18n";
import type { Gesture } from "./avatar-gestures";

export type AvatarMood = "idle" | "thinking" | "talking";
export interface AvatarProps {
  mood: AvatarMood;
  gesture?: Gesture | null;
  className?: string;
}

// Cada personaje se baja solo si se usa.
const CHARACTERS = {
  clasico: dynamic(() => import("./ClassicAvatar").then((m) => m.ClassicAvatar), { ssr: false }),
  banquero: dynamic(() => import("./BankerAvatar").then((m) => m.BankerAvatar), { ssr: false }),
} as const;
type Character = keyof typeof CHARACTERS;

const KEY = "tesoreria-avatar";
const CHANGED = "tesoreria-avatar-change";
const FALLBACK: Character = "clasico";

const read = (): Character => {
  try {
    const v = localStorage.getItem(KEY);
    return v && v in CHARACTERS ? (v as Character) : FALLBACK;
  } catch {
    return FALLBACK;
  }
};
const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};
const useCharacter = () => useSyncExternalStore<Character | null>(subscribe, read, () => null);

export function TreasurerAvatar(props: AvatarProps) {
  const character = useCharacter();
  if (!character) return <div className={props.className} />;
  const Avatar = CHARACTERS[character];
  return <Avatar key={character} {...props} />;
}

/** Cambia de personaje con un toque, sin nombres. Se recuerda en este navegador. */
export function AvatarSwitch({ onSwitch, className }: { onSwitch: () => void; className?: string }) {
  const character = useCharacter();
  const label = tr("Cambiar de avatar");
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        const ids = Object.keys(CHARACTERS) as Character[];
        const next = ids[(ids.indexOf(character ?? FALLBACK) + 1) % ids.length];
        try {
          localStorage.setItem(KEY, next);
        } catch {
          return; // sin localStorage no hay dónde guardarlo
        }
        window.dispatchEvent(new Event(CHANGED));
        onSwitch();
      }}
      className={cn("inline-grid size-7 place-items-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:text-white", className)}
    >
      <Icon name="swap" className="size-3.5" />
    </button>
  );
}
