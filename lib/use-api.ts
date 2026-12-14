"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "@/lib/api-errors";

export interface ApiState<T> {
  data: T | undefined;
  error: ApiClientError | Error | undefined;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (data: T) => void;
}

/**
 * Carga datos al montar la página (una llamada de `api`). Los errores no muestran toast:
 * la página decide cómo mostrarlos (ej. MISSING_DATA → "Primero cargá los datos").
 */
export function useApi<T>(load: () => Promise<T>): ApiState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiClientError | Error | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // La función de carga del primer render (como antes con useCallback(load, [])).
  const [run] = useState(() => load);

  const settle = useCallback((p: Promise<T>, isActive: () => boolean = () => true) => {
    return p.then(
      (d) => {
        if (!isActive()) return;
        setData(d);
        setError(undefined);
        setLoading(false);
      },
      (err: unknown) => {
        if (!isActive()) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      },
    );
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    await settle(run());
  }, [run, settle]);

  // Carga inicial: `loading` ya arranca en true, así que el efecto no toca el estado de forma síncrona.
  useEffect(() => {
    let active = true;
    void settle(run(), () => active);
    return () => {
      active = false;
    };
  }, [run, settle]);

  return { data, error, loading, reload, setData };
}

export function isMissingData(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === "MISSING_DATA";
}
