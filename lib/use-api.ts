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

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await run());
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

export function isMissingData(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === "MISSING_DATA";
}
