"use client";

import { useSyncExternalStore } from "react";
import { getLang } from "@/lib/i18n";
import { forSpeech } from "./speech-text";

/**
 * Voz del tesorero con la síntesis del navegador: gratis, sin mandar el texto a ningún servicio nuestro.
 * Apagada por defecto; se recuerda en este navegador.
 */
const KEY = "tesoreria-voz";
const CHANGED = "tesoreria-voz-change";

const supported = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function voiceOn(): boolean {
  try {
    return supported() && localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};

export const useVoice = () => ({
  supported: useSyncExternalStore(subscribe, supported, () => false),
  on: useSyncExternalStore(subscribe, voiceOn, () => false),
});

export function setVoice(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    return;
  }
  if (!on) hush();
  window.dispatchEvent(new Event(CHANGED));
}

export function hush(): void {
  if (supported()) window.speechSynthesis.cancel();
}

/** Lee el mensaje si la voz está prendida. Corta lo que estaba diciendo. */
export function speak(markdown: string): void {
  if (!voiceOn()) return;
  hush();
  const u = new SpeechSynthesisUtterance(forSpeech(markdown, getLang()));
  const voices = window.speechSynthesis.getVoices();
  // La primera preferencia que el navegador tenga instalada.
  const wanted = getLang() === "en" ? [/^en-US/, /^en/] : [/^es-AR/, /^es-(419|MX|US)/, /^es/];
  const voice = wanted.map((re) => voices.find((v) => re.test(v.lang))).find(Boolean);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (getLang() === "en" ? "en-US" : "es-AR");
  window.speechSynthesis.speak(u);
}
