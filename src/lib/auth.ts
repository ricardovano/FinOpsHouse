import "server-only";

import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "./db";

export const SESSION_COOKIE = "finops_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * `Secure` only makes sense when the page is served over HTTPS. Because the portal
 * can run on a local network over HTTP (or behind a TLS-terminating proxy),
 * we detect the protocol via the proxy and allow forcing it with COOKIE_SECURE=true.
 */
async function shouldUseSecureCookie() {
  if (process.env.COOKIE_SECURE === "true") return true;
  const requestHeaders = await headers();
  const forwardedProto = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  return forwardedProto === "https";
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await shouldUseSecureCookie(),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    await prisma.session
      .deleteMany({ where: { id: hashToken(token) } })
      .catch(() => undefined);
  }

  store.delete(SESSION_COOKIE);
}

export const getSession = cache(async () => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { include: { household: true } } },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session
      .deleteMany({ where: { id: session.id } })
      .catch(() => undefined);
    return null;
  }

  return { user: session.user, household: session.user.household };
});

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export async function requireUser(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export function canWrite(role: Role | string) {
  return role === "ADMIN" || role === "MEMBER";
}

export function isAdmin(role: Role | string) {
  return role === "ADMIN";
}

export async function requireWriter(): Promise<Session> {
  const session = await requireUser();
  if (!canWrite(session.user.role)) {
    redirect("/dashboard?aviso=somente-leitura");
  }
  return session;
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireUser();
  if (!session.user.role || session.user.role !== "ADMIN") {
    redirect("/dashboard?aviso=acesso-restrito");
  }
  return session;
}
