import { makeConfig, simulate } from './bot';

export interface Batch {
  seconds: number;
  goalsFor: number;
  goalsAgainst: number;
  heroGoals: number;
  assists: number;
  rating: number;
  stuck: string[];
}

/** Joga n partidas e resume as médias. SIM_LOG=1 mostra o detalhamento por tipo de lance. */
export function batch(name: string, n: number, o: Parameters<typeof makeConfig>[1], seed = 100): Batch {
  const kinds: Record<string, Record<string, number>> = {};
  const why: Record<string, Record<string, number>> = {};
  const sum = { sec: 0, gf: 0, ga: 0, hg: 0, as: 0, rt: 0, mom: 0, shots: 0, lost: 0, energy: 0 };
  const stuck: string[] = [];
  const times: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = simulate(makeConfig(seed + i * 17, o));
    const d = r.director;
    if (r.stuck) stuck.push(`${seed + i * 17}: ${r.stuck}`);
    sum.sec += r.seconds;
    sum.gf += d.score[0];
    sum.ga += d.score[1];
    sum.hg += d.tally.goals;
    sum.as += d.tally.assists;
    sum.rt += d.rating();
    sum.mom += r.moments.length;
    sum.shots += d.tally.shots;
    sum.lost += d.tally.lost;
    sum.energy += d.ratings.energy;
    times.push(Math.round(r.seconds));
    for (const m of r.moments) {
      (kinds[m.kind] ??= {})[m.end] = (kinds[m.kind][m.end] ?? 0) + 1;
      const key = `${m.end} <- ${m.intents.join(' > ')}`;
      (why[m.kind] ??= {})[key] = (why[m.kind][key] ?? 0) + 1;
    }
  }
  const f = (v: number) => +(v / n).toFixed(2);
  if (import.meta.env.SIM_LOG || process.env.SIM_LOG) {
    console.log(name, JSON.stringify({
      seg: f(sum.sec), faixa: [Math.min(...times), Math.max(...times)], gf: f(sum.gf), ga: f(sum.ga), heroi: f(sum.hg), assist: f(sum.as),
      nota: f(sum.rt), lances: f(sum.mom), chutes: f(sum.shots), perdas: f(sum.lost), energia: f(sum.energy), stuck,
    }));
    console.log(Object.entries(kinds).map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`).join('\n'));
    const only = process.env.SIM_WHY;
    if (only && why[only]) console.log(Object.entries(why[only]).map(([k, v]) => `    ${v}x ${k}`).join('\n'));
  }
  return { seconds: f(sum.sec), goalsFor: f(sum.gf), goalsAgainst: f(sum.ga), heroGoals: f(sum.hg), assists: f(sum.as), rating: f(sum.rt), stuck };
}
