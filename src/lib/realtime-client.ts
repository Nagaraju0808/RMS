"use client";
// Browser side of live updates. Asks the server which delivery is in use, then connects with Socket.IO, Pusher or
// polling. Screens only use on()/off()/watch() and the connection status, whatever the delivery.
type Handler = (data: any) => void;
export type LiveStatus = "connecting" | "live" | "offline";
export interface RealtimeClient {
  on(event: string, h: Handler): void;
  off(event: string, h: Handler): void;
  watch(room: string): void;               // follow a public room: order:<id>, delivery:<token>, table:<id>
  status(): LiveStatus;
  onStatus(h: (s: LiveStatus) => void): () => void;
  close(): void;
}

class Base {
  protected handlers = new Map<string, Set<Handler>>();
  protected st: LiveStatus = "connecting";
  private statusHandlers = new Set<(s: LiveStatus) => void>();
  on(e: string, h: Handler) { if (!this.handlers.has(e)) this.handlers.set(e, new Set()); this.handlers.get(e)!.add(h); }
  off(e: string, h: Handler) { this.handlers.get(e)?.delete(h); }
  protected fire(e: string, d: any) { this.handlers.get(e)?.forEach((h) => { try { h(d); } catch {} }); }
  status() { return this.st; }
  onStatus(h: (s: LiveStatus) => void) { this.statusHandlers.add(h); return () => { this.statusHandlers.delete(h); }; }
  protected setStatus(s: LiveStatus) { if (s !== this.st) { this.st = s; this.statusHandlers.forEach((h) => h(s)); } }
}

/** Polling: GET /api/public/realtime/poll every 2.5 s while the tab is visible (15 s when hidden). */
class PollClient extends Base implements RealtimeClient {
  private rooms = new Set<string>(); private last = 0; private timer: any = null; private stopped = false;
  constructor() { super(); this.tick(); }
  watch(room: string) { this.rooms.add(room); }
  private async tick() {
    if (this.stopped) return;
    try {
      const q = new URLSearchParams({ after: String(this.last), rooms: [...this.rooms].join(",") });
      const r = await fetch(`/api/public/realtime/poll?${q}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const d = await r.json();
      if (this.last) for (const ev of d.events) this.fire(ev.event, ev.data);
      this.last = d.last || this.last;
      this.setStatus("live");
    } catch { this.setStatus("offline"); }
    const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
    this.timer = setTimeout(() => this.tick(), hidden ? 15000 : 2500);
  }
  close() { this.stopped = true; clearTimeout(this.timer); }
}

/** Socket.IO (self-hosted custom server). */
class SocketClient extends Base implements RealtimeClient {
  private s: any; private pendingRooms: string[] = [];
  constructor() {
    super();
    import("socket.io-client").then(({ io }) => {
      this.s = io({ path: "/socket.io" });
      this.s.on("connect", () => { this.setStatus("live"); this.pendingRooms.forEach((r) => this.s.emit("watch", r)); });
      this.s.on("disconnect", () => this.setStatus("offline"));
      this.s.onAny((e: string, d: any) => this.fire(e, d));
    });
  }
  watch(room: string) { this.pendingRooms.push(room); this.s?.connected && this.s.emit("watch", room); }
  close() { this.s?.disconnect(); }
}

/** Pusher Channels (hosted). Staff join their branch's private channel; customers follow public rooms. */
class PusherClient extends Base implements RealtimeClient {
  private p: any; private queued: string[] = [];
  constructor(key: string, cluster: string, branchId?: string | null) {
    super();
    import("pusher-js").then(({ default: Pusher }) => {
      this.p = new Pusher(key, { cluster, channelAuthorization: { endpoint: "/api/realtime/pusher-auth", transport: "ajax" } });
      this.p.connection.bind("state_change", (s: any) => this.setStatus(s.current === "connected" ? "live" : s.current === "connecting" ? "connecting" : "offline"));
      if (branchId) this.sub(`private-branch-${branchId}`);
      this.queued.forEach((c) => this.sub(c));
    });
  }
  private sub(channel: string) { const ch = this.p.subscribe(channel); ch.bind_global((e: string, d: any) => { if (!e.startsWith("pusher:")) this.fire(e, d); }); }
  watch(room: string) { const [k, id] = room.split(":"); const c = `${k}-${id}`; this.p ? this.sub(c) : this.queued.push(c); }
  close() { this.p?.disconnect(); }
}

/** Create the right client for this server. branchId: the logged-in staff member's branch (for Pusher). */
export async function createRealtime(branchId?: string | null): Promise<RealtimeClient> {
  let cfg: any = { provider: "poll" };
  try { cfg = await (await fetch("/api/realtime/config", { cache: "no-store" })).json(); } catch {}
  if (cfg.provider === "socketio") return new SocketClient();
  if (cfg.provider === "pusher" && cfg.key) return new PusherClient(cfg.key, cfg.cluster, branchId);
  return new PollClient();
}
