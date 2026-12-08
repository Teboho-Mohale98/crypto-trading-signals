"use client";

import { useSyncExternalStore } from "react";

import type { JournalTrade } from "@/lib/journal";
import type { AccountCurrency } from "@/lib/symbols";

/** A value kept in this browser's localStorage and shared between components. */
function createStore<T>(key: string, initial: T) {
  let value = initial;
  let loaded = false;
  const listeners = new Set<() => void>();

  const read = () => {
    if (!loaded) {
      loaded = true;
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) value = JSON.parse(raw) as T;
      } catch {
        // Storage blocked or damaged: fall back to the defaults.
      }
    }
    return value;
  };

  const set = (next: T) => {
    value = next;
    loaded = true;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keeps working for this visit only.
    }
    listeners.forEach((fn) => fn());
  };

  const subscribe = (fn: () => void) => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      loaded = false;
      value = initial;
      fn();
    };
    listeners.add(fn);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", onStorage);
    };
  };

  return { get: read, set, use: () => useSyncExternalStore(subscribe, read, () => initial) };
}

export interface Account {
  balance: number;
  currency: AccountCurrency;
  riskPercent: number;
}

export const accountStore = createStore<Account>("signaldesk.account", {
  balance: 10_000,
  currency: "ZAR",
  riskPercent: 1,
});

export const journalStore = createStore<JournalTrade[]>("signaldesk.journal", []);

/** null: alerts off. Otherwise the setups already announced, as "symbol|interval|time". */
export const alertStore = createStore<string[] | null>("signaldesk.alerts", null);
