// Vercel build helper: loads the demo restaurant ONLY when SEED_DEMO=1 and the database has no restaurants yet.
// It never touches a database that already has data (the normal seed deletes and recreates the demo tenants).
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

if (process.env.SEED_DEMO !== "1") process.exit(0);

const prisma = new PrismaClient();
const count = await prisma.restaurant.count();
await prisma.$disconnect();
if (count > 0) {
  console.log(`seed-if-empty: ${count} restaurant(s) already exist – skipping demo seed.`);
  process.exit(0);
}
console.log("seed-if-empty: empty database – loading demo restaurant…");
execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
