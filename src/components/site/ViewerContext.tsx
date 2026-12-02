"use client";

import { createContext, use, useEffect, useState } from "react";
import type { Viewer } from "@/contracts/domain";

/**
 * Who is looking, on the client. Pages render the guest view (cacheable, crawlable); the viewer
 * streams in behind a Suspense boundary through <ViewerBridge> and personal bits light up.
 * `undefined` = not known yet, `null` = guest.
 */
export type AuthMode = "google" | "preview" | "off";

type Ctx = {
  viewer: Viewer | null | undefined;
  setViewer: (v: Viewer | null) => void;
  authMode: AuthMode;
};

const ViewerCtx = createContext<Ctx | null>(null);

export function ViewerProvider({ authMode, children }: { authMode: AuthMode; children: React.ReactNode }) {
  const [viewer, setViewer] = useState<Viewer | null | undefined>(undefined);
  return <ViewerCtx value={{ viewer, setViewer, authMode }}>{children}</ViewerCtx>;
}

export function ViewerBridge({ viewer }: { viewer: Viewer | null }) {
  const ctx = use(ViewerCtx);
  const set = ctx?.setViewer;
  useEffect(() => {
    set?.(viewer);
  }, [set, viewer]);
  return null;
}

export function useViewer(): Viewer | null | undefined {
  return use(ViewerCtx)?.viewer;
}

export function useAuthMode(): AuthMode {
  return use(ViewerCtx)?.authMode ?? "off";
}
