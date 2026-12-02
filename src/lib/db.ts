import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * O SQLite resolve caminhos relativos ao diretório de execução. O Prisma CLI
 * resolve `file:./prisma/dev.db` a partir da raiz do projeto, então fazemos o
 * mesmo aqui para runtime e CLI apontarem para o mesmo arquivo.
 */
function resolveDatabaseUrl() {
  const raw = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
  if (!raw.startsWith("file:")) return raw;
  const filePath = raw.slice("file:".length);
  if (filePath === ":memory:" || path.isAbsolute(filePath)) return raw;
  return `file:${path.join(/*turbopackIgnore: true*/ process.cwd(), filePath)}`;
}

const adapter = new PrismaBetterSqlite3({ url: resolveDatabaseUrl() });

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
