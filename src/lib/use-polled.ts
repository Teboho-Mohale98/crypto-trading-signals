"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface State<T> {
  url: string;
  data: T | null;
  error: string | null;
}

/**
 * Fetch JSON now and then every `everyMs`. Data for an old URL is never returned, and
 * a failed refresh keeps the last good data beside the error.
 */
export function usePolled<T>(url: string, everyMs: number, whileHidden = false) {
  const [state, setState] = useState<State<T>>({ url, data: null, error: null });
  const latest = useRef(url);

  const refresh = useCallback(async () => {
    latest.current = url;
    try {
      const res = await fetch(url);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error(body?.error ?? `The server answered ${res.status}`);
      if (latest.current === url) setState({ url, data: body as T, error: null });
    } catch (err) {
      if (latest.current !== url) return;
      const error = err instanceof Error ? err.message : String(err);
      setState((s) => ({ url, data: s.url === url ? s.data : null, error }));
    }
  }, [url]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const tick = () => {
      if (whileHidden || document.visibilityState === "visible") void refresh();
    };
    const id = setInterval(tick, everyMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh, everyMs, whileHidden]);

  const current = state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : null, refresh };
}
