"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `value`, except while React hydrates the server HTML. The sidebar and the
 * pages share one query cache and hydrate separately, so one of them can find
 * data there that the server did not render.
 */
export function useAfterHydration<T>(value: T): T | undefined {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return hydrated ? value : undefined;
}
