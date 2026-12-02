import { createHash } from "node:crypto";

export function makeExternalId(prefix: string, parts: (string | number)[]) {
  const hash = createHash("sha1")
    .update(parts.join("|"))
    .digest("hex")
    .slice(0, 20);
  return `${prefix}-${hash}`;
}

export function normalizeForId(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
