export function addDecimalStrings(left: string, right: string): string {
  const a = left.replace(/^0+(?=\d)/, "") || "0";
  const b = right.replace(/^0+(?=\d)/, "") || "0";
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return left;
  let i = a.length - 1;
  let j = b.length - 1;
  let carry = 0;
  let out = "";
  while (i >= 0 || j >= 0 || carry) {
    const sum = (i >= 0 ? a.charCodeAt(i--) - 48 : 0) + (j >= 0 ? b.charCodeAt(j--) - 48 : 0) + carry;
    out = String(sum % 10) + out;
    carry = Math.floor(sum / 10);
  }
  return out;
}

export function sumSeriesField(
  series: Array<Record<string, string | null>>,
  key: string,
  zeroKey?: string,
): { total: string | null; incomplete: boolean } {
  let total = "0";
  let seen = false;
  let incomplete = false;
  for (const point of series) {
    if (point.coverage === "none") {
      incomplete = true;
      continue;
    }
    const raw = point[key] ?? (zeroKey ? point[zeroKey] : null);
    if (raw == null || raw === "") {
      if (point.coverage === "zero") {
        seen = true;
        continue;
      }
      return { total: null, incomplete: true };
    }
    if (!/^\d+$/.test(raw)) return { total: null, incomplete: true };
    total = addDecimalStrings(total, raw);
    seen = true;
  }
  if (!seen && series.length > 0) return { total: null, incomplete: true };
  return { total, incomplete };
}
