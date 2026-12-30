const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const TZ = "America/Sao_Paulo";
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonthKey(value: string | undefined | null): value is string {
  return !!value && MONTH_RE.test(value);
}

/** Current month in the family's timezone (America/Sao_Paulo), formatted as YYYY-MM. */
export function currentMonthKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

export function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function resolveMonth(value: string | undefined | null): string {
  return isValidMonthKey(value) ? value : currentMonthKey();
}

/** Month bounds: [start, start of next month). Dates in UTC. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [year, m] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year, m - 1, 1)),
    end: new Date(Date.UTC(year, m, 1)),
  };
}

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 1 + delta, 1));
  return monthKeyOf(date);
}

export function monthKeyOf(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function monthLabel(month: string, opts?: { short?: boolean; withYear?: boolean }): string {
  const [year, m] = month.split("-").map(Number);
  const name = (opts?.short ? MONTHS_SHORT : MONTHS)[m - 1] ?? month;
  const withYear = opts?.withYear ?? true;
  const label = withYear ? `${name} de ${year}` : name;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function monthLabelShort(month: string): string {
  const [, m] = month.split("-").map(Number);
  return MONTHS_SHORT[m - 1] ?? month;
}

export function formatDateBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateShortBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  })
    .format(d)
    .replace(".", "");
}

export function formatWeekdayBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "short",
  })
    .format(d)
    .replace(".", "");
}

/** Converts "YYYY-MM-DD" to a UTC Date (midnight). */
export function parseDateKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysInMonth(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

export function monthProgress(month: string): number {
  const today = todayKey().slice(0, 7);
  if (month < today) return 1;
  if (month > today) return 0;
  const day = Number(todayKey().slice(8, 10));
  return day / daysInMonth(month);
}

export function relativeMonthLabel(month: string): string {
  const diff = monthDiff(currentMonthKey(), month);
  if (diff === 0) return "Este mês";
  if (diff === -1) return "Mês passado";
  if (diff === 1) return "Próximo mês";
  return monthLabel(month);
}

export function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}
