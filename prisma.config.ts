import "dotenv/config";
import { defineConfig } from "prisma/config";

// The Prisma CLI (migrate, seed, studio) talks to Postgres over a direct connection.
// The running app uses the pooled DATABASE_URL through the Neon driver adapter instead.
// The datasource is optional so `prisma generate` also works in CI, where no database exists;
// commands that need a database fail with a clear "no datasource url" error instead.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  ...(url ? { datasource: { url } } : {}),
});
