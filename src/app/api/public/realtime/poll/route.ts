import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession, handler, ok } from "@/lib/api";

const ROOM = /^(order|delivery|table):[a-zA-Z0-9]+$/;
/**
 * Polling for live events (used when the app runs without a long-running server, e.g. on Vercel).
 * Staff (logged in) get their branch's events; anyone may follow public rooms by their long random id
 * (order:<id>, delivery:<trackToken>, table:<id>). ?after=<last id> – without it, returns only the current position.
 */
export const GET = handler(async (req: NextRequest) => {
  const sp = req.nextUrl.searchParams;
  const s = await getSession().catch(() => null);
  const channels = (sp.get("rooms") || "").split(",").filter((r) => ROOM.test(r)).slice(0, 10);
  if (s?.branchId) channels.push(`branch:${s.branchId}`);
  const latest = await prisma.realtimeEvent.findFirst({ orderBy: { id: "desc" }, select: { id: true } });
  const after = Number(sp.get("after"));
  if (!Number.isFinite(after) || after <= 0 || !channels.length) return ok({ last: latest?.id ?? 0, events: [] });
  const events = await prisma.realtimeEvent.findMany({ where: { id: { gt: after }, channel: { in: channels } }, orderBy: { id: "asc" }, take: 200, select: { id: true, channel: true, event: true, data: true } });
  return ok({ last: Math.max(after, latest?.id ?? 0), events });
});
