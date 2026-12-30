import type { MatchType } from "../generated/prisma/enums";

export type RuleLike = {
  id: string;
  pattern: string;
  matchType: MatchType;
  categoryId: string;
  priority: number;
  enabled: boolean;
};

export function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Applies the first matching rule, respecting priority (lower = earlier).
 * Invalid regex patterns are ignored without aborting the import.
 */
export function applyRules(
  description: string,
  rules: RuleLike[],
): string | null {
  const normalized = normalizeText(description);

  const ordered = [...rules]
    .filter((rule) => rule.enabled)
    .sort((a, b) => a.priority - b.priority);

  for (const rule of ordered) {
    if (!rule.pattern.trim()) continue;

    if (rule.matchType === "CONTAINS") {
      if (normalized.includes(normalizeText(rule.pattern))) return rule.categoryId;
    } else if (rule.matchType === "STARTS_WITH") {
      if (normalized.startsWith(normalizeText(rule.pattern))) return rule.categoryId;
    } else {
      try {
        const regex = new RegExp(rule.pattern, "i");
        if (regex.test(description)) return rule.categoryId;
      } catch {
        continue;
      }
    }
  }

  return null;
}

/** Default rules suggested for new households. */
export const DEFAULT_RULES: {
  pattern: string;
  category: string;
  priority?: number;
}[] = [
  { pattern: "pao de acucar", category: "Mercado" },
  { pattern: "mercado", category: "Mercado" },
  { pattern: "carrefour", category: "Mercado" },
  { pattern: "assai", category: "Mercado" },
  { pattern: "ifood", category: "Restaurantes" },
  { pattern: "rappi", category: "Restaurantes" },
  { pattern: "uber eats", category: "Restaurantes" },
  { pattern: "restaurante", category: "Restaurantes" },
  { pattern: "padaria", category: "Restaurantes" },
  { pattern: "uber", category: "Transporte", priority: 20 },
  { pattern: "99app", category: "Transporte" },
  { pattern: "posto", category: "Transporte" },
  { pattern: "ipiranga", category: "Transporte" },
  { pattern: "netflix", category: "Assinaturas" },
  { pattern: "spotify", category: "Assinaturas" },
  { pattern: "apple.com", category: "Assinaturas" },
  { pattern: "google", category: "Assinaturas" },
  { pattern: "drogasil", category: "Saúde" },
  { pattern: "drogaria", category: "Saúde" },
  { pattern: "farmacia", category: "Saúde" },
  { pattern: "academia", category: "Saúde" },
  { pattern: "escola", category: "Educação" },
  { pattern: "curso", category: "Educação" },
  { pattern: "cinemark", category: "Lazer" },
  { pattern: "cinema", category: "Lazer" },
  { pattern: "petz", category: "Pets" },
  { pattern: "cobasi", category: "Pets" },
  { pattern: "zara", category: "Vestuário" },
  { pattern: "renner", category: "Vestuário" },
  { pattern: "decathlon", category: "Vestuário" },
  { pattern: "energia", category: "Utilidades" },
  { pattern: "sabesp", category: "Utilidades" },
  { pattern: "vivo", category: "Utilidades" },
  { pattern: "condominio", category: "Moradia" },
  { pattern: "aluguel", category: "Moradia" },
  { pattern: "seguro", category: "Impostos" },
  { pattern: "ipva", category: "Impostos" },
];
