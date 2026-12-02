// Pusher Channels over its REST API (no SDK needed on the server). Docs: pusher.com/docs/channels/library_auth_reference
import crypto from "crypto";

const cfg = () => ({ appId: process.env.PUSHER_APP_ID || "", key: process.env.PUSHER_KEY || process.env.NEXT_PUBLIC_PUSHER_KEY || "", secret: process.env.PUSHER_SECRET || "", cluster: process.env.PUSHER_CLUSTER || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2" });
export const pusherConfigured = () => { const c = cfg(); return !!(c.appId && c.key && c.secret); };

/** Our room names use ":"; Pusher channel names may not. Staff branch rooms become PRIVATE channels (login checked). */
export function toPusherChannel(room: string) {
  const [kind, id] = room.split(":");
  return kind === "branch" ? `private-branch-${id}` : `${kind}-${id}`;
}

/** Signature for the REST API: HMAC-SHA256 of "METHOD\nPATH\nsorted query". */
export function signRequest(secret: string, method: string, path: string, query: Record<string, string>) {
  const qs = Object.keys(query).sort().map((k) => `${k}=${query[k]}`).join("&");
  return crypto.createHmac("sha256", secret).update(`${method}\n${path}\n${qs}`).digest("hex");
}
/** Auth for a private channel: key:HMAC(secret, "socket_id:channel"). */
export function signChannel(key: string, secret: string, socketId: string, channel: string) {
  return `${key}:${crypto.createHmac("sha256", secret).update(`${socketId}:${channel}`).digest("hex")}`;
}
export function pusherAuth(socketId: string, channel: string) { const c = cfg(); return signChannel(c.key, c.secret, socketId, channel); }

export async function pusherPublish(channel: string, event: string, data: unknown) {
  const c = cfg();
  const body = JSON.stringify({ name: event, channel, data: JSON.stringify(data ?? {}) });
  const path = `/apps/${c.appId}/events`;
  const query: Record<string, string> = { auth_key: c.key, auth_timestamp: String(Math.floor(Date.now() / 1000)), auth_version: "1.0", body_md5: crypto.createHash("md5").update(body).digest("hex") };
  query.auth_signature = signRequest(c.secret, "POST", path, query);
  const r = await fetch(`https://api-${c.cluster}.pusher.com${path}?${new URLSearchParams(query)}`, { method: "POST", headers: { "content-type": "application/json" }, body });
  if (!r.ok) throw new Error(`Pusher ${r.status}`);
}
