"use client";

import { useSyncExternalStore } from "react";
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
  const u = new SpeechSynthesisUtterance(forSpeech(markdown));
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === "es-AR") ?? voices.find((v) => /^es-(419|MX|US)/.test(v.lang)) ?? voices.find((v) => v.lang.startsWith("es"));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "es-AR";
  window.speechSynthesis.speak(u);
}
