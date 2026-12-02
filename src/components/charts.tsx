import { formatBRL, formatBRLCompact } from "@/lib/money";

type DonutDatum = {
  label: string;
  value: number;
  color: string;
};

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: DonutDatum[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative mx-auto h-48 w-48">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="16"
        />
        {total > 0
          ? data.map((item) => {
              const fraction = item.value / total;
              const length = fraction * circumference;
              const gap = data.length > 1 ? 3 : 0;
              const dash = Math.max(0, length - gap);
              const element = (
                <circle
                  key={item.label}
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += length;
              return element;
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] uppercase tracking-wider text-muted">
          {centerLabel}
        </span>
        <span className="mt-1 text-lg font-semibold tabular-nums text-fg">
          {centerValue}
        </span>
      </div>
    </div>
  );
}

export function TrendBars({
  data,
}: {
  data: { month: string; label: string; incomeCents: number; expenseCents: number }[];
}) {
  const max = Math.max(
    1,
    ...data.flatMap((item) => [item.incomeCents, item.expenseCents]),
  );

  return (
    <div>
      <div className="flex items-end justify-between gap-2">
        {data.map((item) => (
          <div key={item.month} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-40 w-full items-end justify-center gap-1">
              <div
                className="w-2.5 rounded-t bg-income/80 sm:w-3.5"
                style={{
                  height: `${Math.max(3, (item.incomeCents / max) * 100)}%`,
                }}
                title={`Receitas: ${formatBRL(item.incomeCents)}`}
              />
              <div
                className="w-2.5 rounded-t bg-expense/80 sm:w-3.5"
                style={{
                  height: `${Math.max(3, (item.expenseCents / max) * 100)}%`,
                }}
                title={`Despesas: ${formatBRL(item.expenseCents)}`}
              />
            </div>
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted">
              {item.label}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-income" /> Receitas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-expense" /> Despesas
        </span>
      </div>
    </div>
  );
}

export function SpendingArea({
  data,
  height = 120,
}: {
  data: { day: number; cumulativeCents: number }[];
  height?: number;
}) {
  if (data.length === 0) return null;
  const width = 600;
  const max = Math.max(1, ...data.map((item) => item.cumulativeCents));
  const step = width / Math.max(1, data.length - 1);
  const points = data.map((item, index) => {
    const x = index * step;
    const y = height - (item.cumulativeCents / max) * (height - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = points.join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  const last = data[data.length - 1];

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-28 w-full"
      >
        <defs>
          <linearGradient id="spend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c6cff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#7c6cff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#spend-fill)" />
        <polyline
          points={line}
          fill="none"
          stroke="#8b7cff"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
        <span>Dia 1</span>
        <span className="font-medium text-fg">
          Acumulado: {formatBRLCompact(last?.cumulativeCents ?? 0)}
        </span>
        <span>Dia {last?.day ?? 0}</span>
      </div>
    </div>
  );
}
