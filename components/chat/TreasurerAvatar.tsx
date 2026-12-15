"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { Gesture } from "./avatar-gestures";

export type AvatarMood = "idle" | "thinking" | "talking";
export interface AvatarProps {
  mood: AvatarMood;
  gesture?: Gesture | null;
  className?: string;
}

// Cada personaje se baja solo si se usa.
const CHARACTERS = {
  clasico: { label: "Clásico", Avatar: dynamic(() => import("./ClassicAvatar").then((m) => m.ClassicAvatar), { ssr: false }) },
  banquero: { label: "Banquero", Avatar: dynamic(() => import("./BankerAvatar").then((m) => m.BankerAvatar), { ssr: false }) },
} as const;
type Character = keyof typeof CHARACTERS;

const KEY = "tesoreria-avatar";
const CHANGED = "tesoreria-avatar-change";
const FALLBACK: Character = "banquero";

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
  const { Avatar } = CHARACTERS[character];
  return <Avatar key={character} {...props} />;
}

/** Elige el personaje. Se recuerda en este navegador. */
export function AvatarPicker({ onPick, className }: { onPick: () => void; className?: string }) {
  const character = useCharacter();
  return (
    <div role="radiogroup" aria-label="Personaje del tesorero" className={cn("inline-flex rounded-full border border-white/15 bg-white/5 p-0.5", className)}>
      {(Object.keys(CHARACTERS) as Character[]).map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={character === id}
          onClick={() => {
            if (character === id) return;
            try {
              localStorage.setItem(KEY, id);
            } catch {
              return; // sin localStorage no hay dónde guardarlo
            }
            window.dispatchEvent(new Event(CHANGED));
            onPick();
          }}
          className={cn("h-7 rounded-full px-3 text-xs font-medium transition", character === id ? "bg-white text-brand-deep" : "text-white/70 hover:text-white")}
        >
          {CHARACTERS[id].label}
        </button>
      ))}
    </div>
  );
}
