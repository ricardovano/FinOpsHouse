/**
 * Bancos brasileiros ainda exportam muitos CSV em Windows-1252/Latin-1.
 * Tentamos UTF-8 estrito primeiro e caímos para windows-1252 se falhar.
 */
export function decodeStatement(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}
