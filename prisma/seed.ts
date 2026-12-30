import "dotenv/config";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { PrismaClient } from "../src/generated/prisma/client";
import type { AccountType, CategoryKind } from "../src/generated/prisma/enums";
import { DEFAULT_RULES } from "../src/lib/categorize";

const rawUrl = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const url = rawUrl.startsWith("file:")
  ? `file:${path.resolve(process.cwd(), rawUrl.slice("file:".length))}`
  : rawUrl;

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url }),
});

/* Deterministic PRNG so the demo dataset is always identical. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261202);
const between = (min: number, max: number) =>
  Math.round(min + rand() * (max - min));

function monthKey(offset: number) {
  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthStart(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

function daysInMonth(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function todayDay() {
  return Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
    }).format(new Date()),
  );
}

async function main() {
  // The seed only populates a completely empty database. Never use a seed to
  // "reset" an existing installation: it may hold accounts, transactions, and
  // real connections imported via Pluggy.
  const existingHouseholds = await prisma.household.count();
  if (existingHouseholds > 0) {
    console.log(
      "Database already initialized; seed skipped to preserve existing data.",
    );
    return;
  }

  console.log("Creating household, members, and accounts...");

  const household = await prisma.household.create({
    data: {
      name: process.env.SEED_HOUSEHOLD_NAME?.trim() || "Casa de Demonstração",
      currency: "BRL",
    },
  });

  await prisma.householdSetup.create({
    data: {
      householdId: household.id,
      monthlyIncomeCents: 1_850_000,
      onboardedAt: new Date(),
    },
  });

  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL ?? "admin@finopshouse.local"
  )
    .trim()
    .toLowerCase();
  const initialPassword =
    process.env.SEED_DEMO_PASSWORD?.trim() ||
    randomBytes(12).toString("base64url");
  const passwordHash = await bcrypt.hash(initialPassword, 12);

  const [adminUser] = await Promise.all([
    prisma.user.create({
      data: {
        householdId: household.id,
        name: "Administrador",
        email: adminEmail,
        passwordHash,
        role: "ADMIN",
        color: "#8b5cf6",
      },
    }),
    prisma.user.create({
      data: {
        householdId: household.id,
        name: "Membro Demo",
        email: "membro@finopshouse.local",
        passwordHash,
        role: "MEMBER",
        color: "#f472b6",
      },
    }),
    prisma.user.create({
      data: {
        householdId: household.id,
        name: "Leitor Demo 1",
        email: "leitor1@finopshouse.local",
        passwordHash,
        role: "VIEWER",
        color: "#38bdf8",
      },
    }),
    prisma.user.create({
      data: {
        householdId: household.id,
        name: "Leitor Demo 2",
        email: "leitor2@finopshouse.local",
        passwordHash,
        role: "VIEWER",
        color: "#fbbf24",
      },
    }),
  ]);

  const accountSeeds: {
    name: string;
    institution: string;
    type: AccountType;
    color: string;
    openingBalanceCents: number;
  }[] = [
    {
      name: "Conta Corrente Nubank",
      institution: "Nubank",
      type: "CHECKING",
      color: "#a855f7",
      openingBalanceCents: 465_000,
    },
    {
      name: "Cartão Nubank",
      institution: "Nubank",
      type: "CREDIT_CARD",
      color: "#8b5cf6",
      openingBalanceCents: -85_000,
    },
    {
      name: "Conta Corrente Itaú",
      institution: "Itaú",
      type: "CHECKING",
      color: "#f97316",
      openingBalanceCents: 780_000,
    },
    {
      name: "Reserva CDB",
      institution: "Nubank",
      type: "SAVINGS",
      color: "#22c55e",
      openingBalanceCents: 1_850_000,
    },
    {
      name: "Carteira",
      institution: "Dinheiro",
      type: "CASH",
      color: "#eab308",
      openingBalanceCents: 35_000,
    },
  ];

  const accounts: Record<string, { id: string }> = {};
  for (const seed of accountSeeds) {
    const account = await prisma.account.create({
      data: {
        householdId: household.id,
        name: seed.name,
        institution: seed.institution,
        type: seed.type,
        color: seed.color,
        openingBalanceCents: seed.openingBalanceCents,
      },
    });
    accounts[seed.name] = account;
  }

  console.log("Creating categories...");

  const expenseCategories: [string, string, string][] = [
    ["Moradia", "#6366f1", "home"],
    ["Mercado", "#22c55e", "shopping-cart"],
    ["Transporte", "#38bdf8", "car"],
    ["Saúde", "#f472b6", "heart-pulse"],
    ["Educação", "#a78bfa", "graduation-cap"],
    ["Lazer", "#fbbf24", "gamepad-2"],
    ["Assinaturas", "#f43f5e", "repeat"],
    ["Restaurantes", "#fb923c", "utensils"],
    ["Vestuário", "#e879f9", "shirt"],
    ["Utilidades", "#2dd4bf", "zap"],
    ["Pets", "#fdba74", "paw-print"],
    ["Viagem", "#60a5fa", "plane"],
    ["Impostos", "#94a3b8", "landmark"],
    ["Cuidados Pessoais", "#f9a8d4", "sparkles"],
    ["Outros", "#64748b", "circle"],
  ];

  const incomeCategories: [string, string, string][] = [
    ["Salário", "#10b981", "wallet"],
    ["Freelance", "#34d399", "laptop"],
    ["Rendimentos", "#2dd4bf", "trending-up"],
    ["Reembolso", "#a3e635", "rotate-ccw"],
    ["Presente", "#fcd34d", "gift"],
  ];

  const transferCategories: [string, string, string][] = [
    ["Transferência entre contas", "#94a3b8", "arrow-left-right"],
    ["Pagamento de fatura", "#fb7185", "credit-card"],
  ];

  const categoryIds = new Map<string, string>();

  const createCategories = async (
    list: [string, string, string][],
    kind: CategoryKind,
    offset: number,
  ) => {
    for (const [index, [name, color, icon]] of list.entries()) {
      const category = await prisma.category.create({
        data: {
          householdId: household.id,
          name,
          color,
          icon,
          kind,
          sortOrder: offset + index * 10,
        },
      });
      categoryIds.set(name, category.id);
    }
  };

  await createCategories(expenseCategories, "EXPENSE", 0);
  await createCategories(incomeCategories, "INCOME", 0);
  await createCategories(transferCategories, "TRANSFER", 0);

  const cat = (name: string) => categoryIds.get(name) ?? null;

  console.log("Creating categorization rules...");
  for (const [index, rule] of DEFAULT_RULES.entries()) {
    const categoryId = cat(rule.category);
    if (!categoryId) continue;
    await prisma.categorizationRule.create({
      data: {
        householdId: household.id,
        pattern: rule.pattern,
        categoryId,
        priority: rule.priority ?? 100 + index,
      },
    });
  }

  const currentMonth = monthKey(0);
  const budgetLimits: Record<string, number> = {
    Moradia: 520_000,
    Mercado: 190_000,
    Transporte: 60_000,
    Saúde: 45_000,
    Educação: 95_000,
    Lazer: 50_000,
    Assinaturas: 15_000,
    Restaurantes: 70_000,
    Vestuário: 35_000,
    Utilidades: 45_000,
    Pets: 25_000,
    Viagem: 60_000,
    Impostos: 90_000,
    "Cuidados Pessoais": 20_000,
    Outros: 30_000,
  };

  console.log("Creating budgets...");
  for (const offset of [-2, -1, 0]) {
    const key = monthKey(offset);
    for (const [category, limit] of Object.entries(budgetLimits)) {
      const categoryId = cat(category);
      if (!categoryId) continue;
      await prisma.budget.create({
        data: {
          householdId: household.id,
          categoryId,
          month: monthStart(key),
          limitCents: limit,
        },
      });
    }
  }

  console.log("Creating savings goals...");
  const goalSeeds: {
    name: string;
    targetCents: number;
    color: string;
    icon: string;
    account: string;
    monthlyCents: number;
    initialCents: number;
  }[] = [
    {
      name: "Reserva de emergência",
      targetCents: 3_000_000,
      color: "#34d399",
      icon: "shield-check",
      account: "Reserva CDB",
      monthlyCents: 150_000,
      initialCents: 800_000,
    },
    {
      name: "Viagem Europa 2027",
      targetCents: 2_000_000,
      color: "#60a5fa",
      icon: "plane",
      account: "Reserva CDB",
      monthlyCents: 60_000,
      initialCents: 200_000,
    },
    {
      name: "Troca do carro",
      targetCents: 6_000_000,
      color: "#f59e0b",
      icon: "car",
      account: "Reserva CDB",
      monthlyCents: 80_000,
      initialCents: 300_000,
    },
    {
      name: "Educação dos filhos",
      targetCents: 5_000_000,
      color: "#a78bfa",
      icon: "graduation-cap",
      account: null as unknown as string,
      monthlyCents: 100_000,
      initialCents: 200_000,
    },
  ];

  for (const seed of goalSeeds) {
    const goal = await prisma.goal.create({
      data: {
        householdId: household.id,
        name: seed.name,
        targetCents: seed.targetCents,
        color: seed.color,
        icon: seed.icon,
        accountId: seed.account ? accounts[seed.account]?.id : null,
        targetDate: new Date(
          Date.UTC(new Date().getUTCFullYear() + 1, 11, 31),
        ),
      },
    });

    await prisma.goalContribution.create({
      data: {
        goalId: goal.id,
        amountCents: seed.initialCents,
        date: monthStart(monthKey(-5)),
        note: "Aporte inicial",
      },
    });

    for (const offset of [-4, -3, -2, -1, 0]) {
      if (offset === 0 && todayDay() < 5) continue;
      await prisma.goalContribution.create({
        data: {
          goalId: goal.id,
          amountCents: seed.monthlyCents,
          date: new Date(monthStart(monthKey(offset)).getTime() + 4 * 86_400_000),
          note: "Aporte mensal",
        },
      });
    }
  }

  console.log("Generating transactions...");

  let txIndex = 0;

  const addTransaction = async (input: {
    account: string;
    month: string;
    day: number;
    amountCents: number;
    description: string;
    category: string;
    notes?: string;
  }) => {
    const lastDay = input.month === currentMonth ? todayDay() : daysInMonth(input.month);
    if (input.day > lastDay) return;
    const [year, month] = input.month.split("-").map(Number);
    const safeDay = Math.min(input.day, daysInMonth(input.month));
    const postedAt = new Date(Date.UTC(year, month - 1, safeDay));
    const account = accounts[input.account];
    if (!account) return;
    txIndex += 1;
    await prisma.transaction.create({
      data: {
        accountId: account.id,
        categoryId: cat(input.category),
        postedAt,
        amountCents: input.amountCents,
        description: input.description,
        notes: input.notes,
        externalId: `seed-${input.month}-${txIndex}`,
        createdById: adminUser.id,
      },
    });
  };

  for (const offset of [-3, -2, -1, 0]) {
    const key = monthKey(offset);
    const m = (day: number) => ({ month: key, day });

    await addTransaction({
      ...m(5),
      account: "Conta Corrente Nubank",
      amountCents: 1_850_000,
      description: "SALARIO EMPRESA DEMO LTDA",
      category: "Salário",
    });

    await addTransaction({
      ...m(10),
      account: "Conta Corrente Itaú",
      amountCents: -420_000,
      description: "ALUGUEL APTO ALVORADA",
      category: "Moradia",
    });

    await addTransaction({
      ...m(12),
      account: "Conta Corrente Itaú",
      amountCents: -85_000,
      description: "CONDOMINIO EDIFICIO ALVORADA",
      category: "Moradia",
    });

    await addTransaction({
      ...m(15),
      account: "Conta Corrente Itaú",
      amountCents: -between(16_000, 27_000),
      description: "ENERGIA SAO PAULO",
      category: "Utilidades",
    });

    await addTransaction({
      ...m(18),
      account: "Conta Corrente Itaú",
      amountCents: -12_990,
      description: "VIVO FIBRA INTERNET",
      category: "Utilidades",
    });

    await addTransaction({
      ...m(20),
      account: "Conta Corrente Itaú",
      amountCents: -8_540,
      description: "SABESP AGUA",
      category: "Utilidades",
    });

    await addTransaction({
      ...m(5),
      account: "Conta Corrente Itaú",
      amountCents: -95_000,
      description: "ESCOLA MONTEIRO LOBATO",
      category: "Educação",
    });

    await addTransaction({
      ...m(8),
      account: "Conta Corrente Itaú",
      amountCents: -32_000,
      description: "PORTO SEGURO AUTOMOVEL",
      category: "Impostos",
    });

    for (const day of [3, 9, 16, 23]) {
      await addTransaction({
        ...m(day),
        account: "Conta Corrente Nubank",
        amountCents: -between(18_000, 52_000),
        description: [
          "PAO DE ACUCAR",
          "MERCADO MUNDIAL",
          "ASSAI ATACADISTA",
          "CARREFOUR",
        ][day % 4],
        category: "Mercado",
      });
    }

    await addTransaction({
      ...m(7),
      account: "Cartão Nubank",
      amountCents: -between(14_000, 32_000),
      description: "MERCADO LIVRE",
      category: "Mercado",
    });

    for (const [index, day] of [6, 13, 21].entries()) {
      await addTransaction({
        ...m(day),
        account: "Conta Corrente Nubank",
        amountCents: -between(1_800, 4_200),
        description: ["UBER *TRIP", "99APP", "UBER *TRIP"][index],
        category: "Transporte",
      });
    }

    await addTransaction({
      ...m(11),
      account: "Cartão Nubank",
      amountCents: -between(24_000, 34_000),
      description: "POSTO IPIRANGA",
      category: "Transporte",
    });

    for (const [index, day] of [7, 14, 22].entries()) {
      await addTransaction({
        ...m(day),
        account: "Cartão Nubank",
        amountCents: -between(4_500, 18_000),
        description: ["IFOOD *RESTAURANTE", "RAPPI *JAPA", "UBER EATS"][index],
        category: "Restaurantes",
      });
    }

    await addTransaction({
      ...m(9),
      account: "Carteira",
      amountCents: -2_500,
      description: "PADARIA REAL",
      category: "Restaurantes",
    });

    await addTransaction({
      ...m(8),
      account: "Cartão Nubank",
      amountCents: -5_590,
      description: "NETFLIX.COM",
      category: "Assinaturas",
    });

    await addTransaction({
      ...m(12),
      account: "Cartão Nubank",
      amountCents: -3_490,
      description: "SPOTIFY BRASIL",
      category: "Assinaturas",
    });

    await addTransaction({
      ...m(15),
      account: "Cartão Nubank",
      amountCents: -1_290,
      description: "APPLE.COM/BILL ICLOUD",
      category: "Assinaturas",
    });

    await addTransaction({
      ...m(17),
      account: "Cartão Nubank",
      amountCents: -between(7_000, 12_000),
      description: "DROGASIL",
      category: "Saúde",
    });

    await addTransaction({
      ...m(4),
      account: "Conta Corrente Nubank",
      amountCents: -12_990,
      description: "ACADEMIA BLUEFIT",
      category: "Saúde",
    });

    await addTransaction({
      ...m(19),
      account: "Cartão Nubank",
      amountCents: -6_500,
      description: "CINEMARK SHOPPING",
      category: "Lazer",
    });

    await addTransaction({
      ...m(24),
      account: "Cartão Nubank",
      amountCents: -between(8_000, 19_000),
      description: "AMAZON BR",
      category: "Lazer",
    });

    await addTransaction({
      ...m(26),
      account: "Cartão Nubank",
      amountCents: -12_400,
      description: "PETZ",
      category: "Pets",
    });

    await addTransaction({
      ...m(27),
      account: "Cartão Nubank",
      amountCents: -between(18_000, 35_000),
      description: "ZARA BRASIL",
      category: "Vestuário",
    });

    await addTransaction({
      ...m(28),
      account: "Cartão Nubank",
      amountCents: -8_900,
      description: "CABELEIREIRO STUDIO W",
      category: "Cuidados Pessoais",
    });

    if (offset % 2 === 0) {
      await addTransaction({
        ...m(18),
        account: "Conta Corrente Nubank",
        amountCents: 180_000,
        description: "PIX RECEBIDO FREELANCE",
        category: "Freelance",
      });
    }

    await addTransaction({
      ...m(20),
      account: "Reserva CDB",
      amountCents: 4_500,
      description: "RENDIMENTO CDB",
      category: "Rendimentos",
    });

    // Transfers between accounts (excluded from income/expense totals)
    await addTransaction({
      ...m(6),
      account: "Conta Corrente Nubank",
      amountCents: -150_000,
      description: "TRANSFERENCIA PARA RESERVA",
      category: "Transferência entre contas",
    });
    await addTransaction({
      ...m(6),
      account: "Reserva CDB",
      amountCents: 150_000,
      description: "TRANSFERENCIA DA CONTA CORRENTE",
      category: "Transferência entre contas",
    });

    await addTransaction({
      ...m(25),
      account: "Conta Corrente Nubank",
      amountCents: -320_000,
      description: "PAGAMENTO FATURA CARTAO NUBANK",
      category: "Pagamento de fatura",
    });
    await addTransaction({
      ...m(25),
      account: "Cartão Nubank",
      amountCents: 320_000,
      description: "PAGAMENTO RECEBIDO",
      category: "Pagamento de fatura",
    });
  }

  // A one-off trip to give context to the travel budget.
  await addTransaction({
    month: monthKey(-2),
    day: 14,
    account: "Cartão Nubank",
    amountCents: -185_000,
    description: "DECOLAR POUSADA PRAIA",
    category: "Viagem",
  });

  console.log(`Seed complete: ${txIndex} transactions.`);
  console.log(`Initial admin login: ${adminEmail}`);
  console.log(`Initial password (all 4 seeded users): ${initialPassword}`);
  console.log("Change these passwords in Settings after signing in.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
