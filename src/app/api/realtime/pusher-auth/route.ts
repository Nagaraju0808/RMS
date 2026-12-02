import { NextRequest } from "next/server";
import { ApiError, handler, ok, requireSession } from "@/lib/api";
import { pusherAuth, pusherConfigured } from "@/lib/services/pusher";
/** Pusher asks here before a staff device may listen to its branch's private channel. */
export const POST = handler(async (req: NextRequest) => {
  const s = await requireSession();
  if (!pusherConfigured()) throw new ApiError(404, "Pusher is not set up.");
  const form = new URLSearchParams(await req.text());
  const socketId = form.get("socket_id") || "", channel = form.get("channel_name") || "";
  if (!/^\d+\.\d+$/.test(socketId)) throw new ApiError(400, "Bad socket id.");
  if (channel !== `private-branch-${s.branchId}`) throw new ApiError(403, "You can only listen to your own branch.");
  return ok({ auth: pusherAuth(socketId, channel) });
});
