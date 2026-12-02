import { NextRequest } from "next/server";
import crypto from "crypto";
import { ApiError, handler, ok, requireSession } from "@/lib/api";
import { storeFile } from "@/lib/services/storage";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
/** Upload a menu photo or logo (Vercel Blob or the local uploads folder – see lib/services/storage.ts). */
export const POST = handler(async (req: NextRequest) => {
  const s = await requireSession("menu.manage");
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No file.");
  if (file.size > 3_000_000) throw new ApiError(400, "Image is too big (max 3 MB).");
  const buf = Buffer.from(await file.arrayBuffer());
  // Trust the file's first bytes, not the name or the type the browser claims.
  const sniff = buf.subarray(0, 4).toString("hex") === "89504e47" ? "image/png" : buf.subarray(0, 3).toString("hex") === "ffd8ff" ? "image/jpeg" : buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
  const ext = sniff ? TYPES[sniff] : undefined;
  if (!ext) throw new ApiError(400, "Only PNG, JPG or WEBP images are allowed.");
  const url = await storeFile(`${s.restaurantId}/${crypto.randomUUID()}.${ext}`, buf, sniff!);
  return ok({ url });
});
