import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { rateLimit } from "@/lib/ratelimit";

describe("rate limit", () => {
  it("allows up to the limit in a window (memory store)", async () => {
    const k = `t-${Math.random()}`;
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rateLimit(k, 3, 60_000));
    expect(r).toEqual([true, true, true, false]);
  });
  it("every caller awaits it (a missing await would never block anything)", () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && files.push(p); } };
    walk("src");
    const bad = files.filter((f) => !f.endsWith("ratelimit.ts")).flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /rateLimit\(/.test(l) && !/await rateLimit\(/.test(l) && !/import/.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(bad).toEqual([]);
  });
});
