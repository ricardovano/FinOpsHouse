const BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const BRL_COMPACT = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatBRL(cents: number): string {
  return BRL.format(cents / 100);
}

export function formatBRLSigned(cents: number): string {
  const formatted = BRL.format(Math.abs(cents) / 100);
  if (cents > 0) return `+${formatted}`;
  if (cents < 0) return `-${formatted}`;
  return formatted;
}

export function formatBRLCompact(cents: number): string {
  if (Math.abs(cents) < 100_000) return formatBRL(cents);
  return BRL_COMPACT.format(cents / 100);
}

export function formatPercent(value: number, digits = 0): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    maximumFractionDigits: digits,
  }).format(value);
}

/**
 * Converte texto monetário em centavos. Aceita "1.234,56", "1234.56",
 * "R$ 1.234,56", "-45,90" e "(45,90)".
 */
export function parseAmountToCents(input: string | number): number {
  if (typeof input === "number") {
    return Number.isFinite(input) ? Math.round(input * 100) : 0;
  }

  let text = input
    .replace(/\u00a0/g, " ")
    .replace(/R\$/gi, "")
    .replace(/\s/g, "")
    .trim();

  if (!text) return 0;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }

  const hasComma = text.includes(",");
  const hasDot = text.includes(".");

  if (hasComma && hasDot) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (hasDot) {
    const parts = text.split(".");
    const last = parts[parts.length - 1];
    if (parts.length > 2 || last.length === 3) {
      text = parts.join("");
    }
  }

  const value = Number.parseFloat(text.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(value)) return 0;
  return Math.round((negative ? -value : value) * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(1, value));
}
