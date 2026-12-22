import { puzzleFor, scoreDaily, searchDaily, solveDaily } from '../src/daily/daily';
const samples = Number(process.argv[2] ?? 60),
  width = Number(process.argv[3] ?? 640);
const signed: number[] = [];
const gaps: number[] = [],
  times: number[] = [],
  naive: number[] = [];
for (let i = 0; i < samples; i++) {
  const p = puzzleFor(new Date(2026, 11, 22 + i));
  const start = performance.now();
  const best = solveDaily(p);
  times.push(performance.now() - start);
  const wide = searchDaily(p, width).minutes;
  const reference = Math.max(best.minutes, wide);
  signed.push(100 * (1 - best.minutes / wide));
  const route = p.ctx.grid.flatMap((t, i) => (t ? [i] : [])).slice(0, p.maxRoute);
  const baseline = Math.max(...route.map((_, j) => scoreDaily(p, route.slice(0, j + 1)).minutes));
  gaps.push(100 * (1 - best.minutes / reference));
  naive.push((100 * baseline) / reference);
  if (process.env.TRACE)
    console.log(
      p.date,
      p.ctx.rule,
      best.minutes,
      reference,
      gaps.at(-1)?.toFixed(2),
      naive.at(-1)?.toFixed(2),
      best.route.map((t) => p.ctx.grid[t]!.room).join(' ')
    );
}
console.log(
  samples,
  'jours, largeur de référence',
  width,
  'atteinte ou dépassée',
  signed.filter((n) => n <= 0).length,
  'fois'
);
for (const [name, series] of Object.entries({
  signedPercent: signed,
  shortfallPercent: gaps,
  ms: times,
  naivePercent: naive,
})) {
  series.sort((a, b) => a - b);
  console.log(
    name,
    'moyenne',
    series.reduce((a, b) => a + b) / samples,
    'p95',
    series[Math.floor(samples * 0.95)],
    'max',
    series.at(-1)
  );
}
