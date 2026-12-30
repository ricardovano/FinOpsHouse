/**
 * Brazilian banks still export many CSV files in Windows-1252/Latin-1.
 * Try strict UTF-8 first and fall back to windows-1252 if it fails.
 */
export function decodeStatement(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}
