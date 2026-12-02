// Where uploaded photos/logos go. Vercel Blob when BLOB_READ_WRITE_TOKEN is set (Vercel has no lasting disk),
// otherwise the server's own public/uploads folder (self-hosted / Docker).
import { mkdir, writeFile } from "fs/promises";
import path from "path";

export async function storeFile(key: string, data: Buffer, contentType: string): Promise<string> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const r = await put(`uploads/${key}`, data, { access: "public", contentType, addRandomSuffix: false, token: process.env.BLOB_READ_WRITE_TOKEN });
    return r.url;
  }
  const file = path.join(process.cwd(), "public", "uploads", key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return `/uploads/${key}`;
}
