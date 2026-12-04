export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Math.round(value * 100)}%`;
}

/** Traffic light against the target margin: red below, amber within 10 points above, green beyond. */
export function marginTone(margin: number | null, target: number): string {
  if (margin === null) return "text-muted-foreground";
  if (margin < target) return "text-red-400";
  if (margin < target + 0.1) return "text-amber-400";
  return "text-emerald-400";
}
