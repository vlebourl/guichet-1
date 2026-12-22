type Lang = 'fr' | 'en';
const SUFFIX = {
  fr: ['', 'k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td', 'Qa', 'Qd'],
  en: ['', 'k', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'],
};
/** 1234567 -> "1,23 M". Always three significant digits above 1000. */
export function num(x: number, lang: Lang): string {
  if (!Number.isFinite(x)) return '∞';
  const sep = lang === 'fr' ? ',' : '.';
  const a = Math.abs(x);
  if (a < 10) return x.toFixed(a === Math.floor(a) ? 0 : 1).replace('.', sep);
  if (a < 1000) return String(Math.floor(x));
  let e = Math.floor(Math.log10(a) / 3 + 1e-9);
  let v = x / 10 ** (e * 3);
  if (Math.abs(v) >= 999.5) { e++; v /= 1000; }
  if (e >= 10) { const p = Math.floor(Math.log10(a) + 1e-9); return (x / 10 ** p).toFixed(2).replace('.', sep) + 'e' + p; }
  const s = v.toFixed(Math.abs(v) < 9.995 ? 2 : Math.abs(v) < 99.95 ? 1 : 0).replace('.', sep);
  return `${s}\u00a0${SUFFIX[lang][e]}`;
}
export const euro = (x: number, lang: Lang) => (lang === 'fr' ? `${num(x, lang)}\u00a0€` : `€${num(x, lang)}`);
const UNITS: [min: number, fr: [string, string], en: [string, string]][] = [
  [365.25 * 1440 * 100, ['siècle', 'siècles'], ['century', 'centuries']],
  [365.25 * 1440, ['an', 'ans'], ['year', 'years']],
  [1440, ['jour', 'jours'], ['day', 'days']],
  [60, ['heure', 'heures'], ['hour', 'hours']],
  [0, ['minute', 'minutes'], ['minute', 'minutes']],
];
/** Fictional wasted time: minutes -> "3,2 siècles", then "1,20 Md ans". */
export function duration(min: number, lang: Lang): string {
  const years = min / (365.25 * 1440);
  if (years >= 10000) return `${num(years, lang)} ${lang === 'fr' ? (years >= 1e6 ? "d'années" : 'ans') : 'years'}`;
  const u = UNITS.find(([m]) => min >= m)!;
  const v = u[0] ? min / u[0] : min, names = lang === 'fr' ? u[1] : u[2];
  return `${num(v, lang)} ${names[lang === 'fr' ? (v >= 2 ? 1 : 0) : v === 1 ? 0 : 1]}`;
}
/** Real seconds -> "3 h 05" / "12 min" / "40 s". */
export function realTime(sec: number): string {
  if (sec < 60) return `${Math.floor(sec)} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min`;
  return `${Math.floor(sec / 3600)} h ${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`;
}
