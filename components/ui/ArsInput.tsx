"use client";

import type { ChangeEvent, InputHTMLAttributes } from "react";
import { formatNumber } from "@/lib/format";

const digitsOf = (s: string) => s.replace(/\D/g, "");

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "max"> {
  value: number;
  max: number;
  onChange: (v: number) => void;
}

/** Campo de pesos enteros: muestra los miles con puntos y no mueve el cursor al editar en el medio. */
export function ArsInput({ value, max, onChange, ...rest }: Props) {
  function handle(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const digitsAfterCaret = digitsOf(el.value.slice(el.selectionStart ?? el.value.length)).length;
    onChange(Math.min(Number(digitsOf(el.value).slice(0, 15)), max));
    requestAnimationFrame(() => {
      let pos = el.value.length;
      for (let left = digitsAfterCaret; left > 0 && pos > 0; pos--) if (/\d/.test(el.value[pos - 1])) left--;
      el.setSelectionRange(pos, pos);
    });
  }
  return <input type="text" inputMode="numeric" autoComplete="off" placeholder="0" {...rest} value={value ? formatNumber(value) : ""} onChange={handle} />;
}
