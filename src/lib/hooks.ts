"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** window.location.origin on the client, "" during server render. */
export function useOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );
}

/** Raw localStorage string (null on the server or if storage is blocked). */
export function useStoredString(key: string): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
}
