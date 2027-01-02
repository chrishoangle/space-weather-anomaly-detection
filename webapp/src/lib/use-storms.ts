"use client";

import { useEffect, useState } from "react";
import type { StormRecord } from "./evaluation";

let cached: Promise<StormRecord[]> | null = null;

function load(): Promise<StormRecord[]> {
  cached ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/storms.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((j: { storms: StormRecord[] }) => j.storms)
    .catch((error) => {
      cached = null;
      throw error;
    });
  return cached;
}

export function useStorms() {
  const [state, setState] = useState<{ storms?: StormRecord[]; error?: string }>({});
  useEffect(() => {
    let live = true;
    load().then(
      (storms) => live && setState({ storms }),
      (error: Error) => live && setState({ error: error.message }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}
