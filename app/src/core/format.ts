// Display helpers. Times are local ISO strings without a zone ("2022-12-23T06:00").

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(iso: string) {
  const [d, t = '00:00'] = iso.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  return {y, m, day, hh, mm};
}

export function clockTime(iso: string): string {
  const {hh, mm} = parts(iso);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}

export function shortHour(iso: string): string {
  const {hh} = parts(iso);
  if (hh === 0) return '12a';
  if (hh === 12) return '12p';
  return hh < 12 ? `${hh}a` : `${hh - 12}p`;
}

export function dayLabel(iso: string): string {
  const {y, m, day} = parts(iso);
  const date = new Date(Date.UTC(y, m - 1, day));
  return `${DAYS[date.getUTCDay()]} ${MONTHS[m - 1]} ${day}`;
}

export function fullStamp(iso: string): string {
  const {y} = parts(iso);
  return `${dayLabel(iso)} ${y} · ${clockTime(iso)}`;
}

/** Whole hours between two local ISO hours. */
export function hoursBetween(a: string, b: string): number {
  const toMs = (iso: string) => {
    const {y, m, day, hh, mm} = parts(iso);
    return Date.UTC(y, m - 1, day, hh, mm);
  };
  return (toMs(b) - toMs(a)) / 3_600_000;
}

export function addHours(iso: string, h: number): string {
  const {y, m, day, hh, mm} = parts(iso);
  const d = new Date(Date.UTC(y, m - 1, day, hh, mm) + Math.round(h * 60) * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function inHours(h: number): string {
  if (h <= 0) return 'now';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  const whole = Math.floor(h);
  const min = Math.round((h - whole) * 60);
  return min === 0 ? `${whole} h` : `${whole} h ${min} min`;
}

/** "3 h ago", or "just now" (never "now ago"). */
export function ago(h: number): string {
  return h < 1 / 60 ? 'just now' : `${inHours(h)} ago`;
}

export function deg(f: number): string {
  return `${Math.round(f)}°`;
}
