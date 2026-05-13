export function formatCompactNumber(value: number | string | null | undefined) {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric)) return "0";
  if (Math.abs(numeric) < 1000) return String(numeric);

  const compact = numeric / 1000;
  const formatted = compact >= 10 || Number.isInteger(compact)
    ? Math.round(compact).toString()
    : compact.toFixed(1).replace(".", ",");

  return `${formatted}k`;
}
