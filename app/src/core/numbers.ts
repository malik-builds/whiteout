// Guard for the on-device language model: it may reword an answer, but every
// number, time and temperature in the approved answer must survive unchanged.

const NUMBER = /-?\d+(?:[.:]\d+)?/g;

export function numbersIn(text: string): string[] {
  // "2:00 AM" and "2 AM" are the same time; compare them as the same number.
  const normalized = text.replace(/\b(\d{1,2}):00\b/g, '$1');
  return (normalized.match(NUMBER) ?? []).map((n) => n.replace(/^-0$/, '0'));
}

/** True when every number in `original` appears in `rewritten` at least as many times. */
export function numbersPreserved(original: string, rewritten: string): boolean {
  const need = count(numbersIn(original));
  const have = count(numbersIn(rewritten));
  for (const [n, k] of need) if ((have.get(n) ?? 0) < k) return false;
  return true;
}

/** True when the rewrite adds a number the original never had (a made-up fact). */
export function inventsNumbers(original: string, rewritten: string): boolean {
  const known = new Set(numbersIn(original));
  return numbersIn(rewritten).some((n) => !known.has(n));
}

function count(xs: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}
