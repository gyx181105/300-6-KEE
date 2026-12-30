// One closed cohort. Each record represents an observed event or right censor.
// Process simultaneous events before removing censored subjects at that time.
export type FollowUp = { time: number; event: number };
export type RiskRow = { time: number; risk: number; events: number; censored: number };
export type RocPoint = { fpr: number; tpr: number; threshold?: number };

const binary = (n: number) => n === 0 || n === 1;
export function riskTable(records: FollowUp[]): RiskRow[] | undefined {
  const byTime = new Map<number, RiskRow>();
  for (const { time, event } of records) {
    if (!binary(event) || !Number.isFinite(time) || time < 0) return;
    const row = byTime.get(time) ?? { time, risk: 0, events: 0, censored: 0 };
    if (event) row.events++; else row.censored++;
    byTime.set(time, row);
  }
  let remaining = records.length;
  return [...byTime.values()].sort((a, b) => a.time - b.time).map(row => {
    row.risk = remaining;
    remaining -= row.events + row.censored;
    return row;
  });
}

export function kaplanMeier(rows: RiskRow[]) {
  if (!rows.length || !(rows[rows.length - 1].time > 0)) return;
  let survival = 1;
  let remaining = rows[0].risk;
  const points = [];
  for (const [i, row] of rows.entries()) {
    const { time, risk, events, censored } = row;
    if (!Number.isFinite(time) || time < 0 || (i && time <= rows[i - 1].time) ||
        ![risk, events, censored].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !risk || risk !== remaining || events + censored > risk) return;
    survival *= (risk - events) / risk;
    points.push({ ...row, survival });
    remaining -= events + censored;
  }
  return points;
}

// Larger scores indicate the positive class. Tie blocks cross one threshold
// together, so the area does not depend on input order.
export function rocFromScores(records: { label: number; score: number }[]): RocPoint[] | undefined {
  if (records.some(r => !binary(r.label) || !Number.isFinite(r.score))) return;
  const positives = records.filter(r => r.label === 1).length;
  const negatives = records.length - positives;
  if (!positives || !negatives) return;
  const sorted = [...records].sort((a, b) => b.score - a.score);
  const points: RocPoint[] = [{ fpr: 0, tpr: 0 }];
  let tp = 0, fp = 0;
  for (let i = 0; i < sorted.length; i++) {
    const { label, score } = sorted[i];
    if (label) tp++; else fp++;
    if (sorted[i + 1]?.score !== score) points.push({ fpr: fp / negatives, tpr: tp / positives, threshold: score });
  }
  return points;
}

export function rocArea(points: RocPoint[]) {
  if (points.length < 2 || points[0].fpr !== 0 || points[0].tpr !== 0 ||
      points.at(-1)?.fpr !== 1 || points.at(-1)?.tpr !== 1) return;
  let area = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (![b.fpr, b.tpr].every(Number.isFinite) || b.fpr < a.fpr || b.tpr < a.tpr) return;
    area += (b.fpr - a.fpr) * (a.tpr + b.tpr) / 2;
  }
  return area;
}

export type Forecast = { time: number; label: string; values: number[] };
export function validForecast(points: Forecast[], quantiles: number[]) {
  const mid = Math.floor(quantiles.length / 2);
  return [3, 5, 7].includes(quantiles.length) && quantiles[mid] === 50 &&
    quantiles.every((q, j) => q > 0 && q < 100 && (!j || q > quantiles[j - 1]) &&
      q + quantiles[quantiles.length - 1 - j] === 100) &&
    points.length >= 2 && points.every(({ time, values }, i) =>
      Number.isFinite(time) && (!i || time > points[i - 1].time) && values.length === quantiles.length &&
      values.every((v, j) => Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER && (!j || v >= values[j - 1])));
}
