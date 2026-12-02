"use client";
import * as React from "react";
import { createRealtime, RealtimeClient } from "@/lib/realtime-client";

export type Me = {
  user: { id: string; name: string; role: string };
  restaurant: { id: string; name: string; slug: string; type: string; currency: string; onboarded: boolean; logoUrl?: string | null; languages: string[] };
  branches: { id: string; name: string }[];
  branch: { id: string; name: string; settings: any } | null;
  features: Record<string, boolean>;
  nav: { href: string; label: string; icon: string }[];
};
const Ctx = React.createContext<{ me: Me | null; reload: () => void; live: RealtimeClient | null }>({ me: null, reload: () => {}, live: null });
export const useApp = () => React.useContext(Ctx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = React.useState<Me | null>(null);
  const [live, setLive] = React.useState<RealtimeClient | null>(null);
  const load = React.useCallback(() => {
    fetch("/api/auth/me").then(async (r) => {
      if (r.status === 401) { location.href = "/login"; return; }
      const d = await r.json(); setMe(d);
      try { localStorage.setItem("df-cache:/api/auth/me", JSON.stringify(d)); } catch {}
    }).catch(() => {
      // Offline: use the last known login details so POS and kitchen keep working.
      try { const c = localStorage.getItem("df-cache:/api/auth/me"); if (c) setMe(JSON.parse(c)); } catch {}
    });
  }, []);
  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    if (!me) return;
    let client: RealtimeClient | null = null, gone = false;
    createRealtime(me.branch?.id).then((c) => { if (gone) c.close(); else { client = c; setLive(c); } });
    return () => { gone = true; client?.close(); };
  }, [me?.branch?.id]); // eslint-disable-line
  return <Ctx.Provider value={{ me, reload: load, live }}>{children}</Ctx.Provider>;
}

/** Subscribe to a live event for the current branch. */
export function useLive(event: string, cb: (data: any) => void) {
  const { live } = useApp();
  const ref = React.useRef(cb);
  ref.current = cb;
  React.useEffect(() => {
    if (!live) return;
    const h = (d: any) => ref.current(d);
    live.on(event, h);
    return () => { live.off(event, h); };
  }, [live, event]);
}
