import { describe, expect, it } from 'vitest';
import * as E from '../src/core/engine';

describe('équilibre des achats', () => {
  it('annonce le vrai palier où les recettes doublent', () => {
    for (let l = 1; l < 1700; l++) {
      const at = E.nextDouble('guichet', l)!, jump = (n: number) => E.levelMul(n) / n / (E.levelMul(n - 1) / (n - 1));
      if (l > 1 && at !== null) expect(jump(at)).toBeCloseTo(2);
      if (l > 1 && at !== l + 1) expect(jump(l + 1)).toBeCloseTo(1);
    }
    expect(E.nextDouble('plante', 5)).toBeNull();
  });
  it('aucun service de la mairie n’est un piège au milieu de la première partie', () => {
    const s = E.newGame(1), levels = { guichet: 58, photocopieuse: 45, attente: 52, identite: 41, cafe: 33, a38: 32 };
    s.seen.push('agents', 'patience', ...Object.keys(levels).map((id) => 'room.' + id));
    s.run.agents = 73; Object.assign(s.run.levels, levels);
    s.run.projects = ['double', 'chaises', 'bareme', 'couloir', 'caisse', 'carbone'];
    E.arrange(s); E.autoPlan(s);
    const pay = E.visibleServices(s).map((id) => E.serviceCost(s, id) / E.gainOf(s, { kind: 'service', id }).income);
    expect(Math.max(...pay)).toBeLessThan(90 * 60);
  });
});

/** Follows a first game: whatever is announced as « coming up » must be what comes next. */
describe('prochaine nouveauté', () => {
  it('rien avant le premier agent', () => {
    expect(E.nextUp(E.newGame(0))).toBeNull();
  });
  it('annonce toujours ce qui arrive ensuite', () => {
    const s = E.newGame(0);
    s.run.money = 1e12; s.run.earned = 1; s.stats.cracks = 1;
    let told: string | undefined, n = 0;
    for (let i = 0; i < 1500; i++) {
      s.run.earned *= 1.02; s.stats.earned = s.run.earned;
      const fresh = E.reveal(s);
      if (fresh.length && told && fresh[0] !== 'room.attente') { expect(fresh[0]).toBe(told); n++; }
      if (s.run.agents === 0) E.buyAgent(s);
      for (const id of E.visibleServices(s)) while (s.run.levels[id] < 5 && E.buyService(s, id));
      for (const id of E.visibleProjects(s)) E.buyProject(s, id);
      s.run.money = 1e12;
      const next = E.nextUp(s);
      told = next?.key;
      if (next) { expect(next.part).toBeGreaterThanOrEqual(0); expect(next.part).toBeLessThanOrEqual(1); }
    }
    expect(s.seen).toContain('reform');
    expect(n).toBeGreaterThan(8);
  });
  it('montre l’avancée vers la réforme, puis se tait quand elle est prête', () => {
    const s = E.newGame(0);
    s.run.agents = 1;
    s.seen.push('agents', 'room.guichet', 'equation', 'guichet2', 'projects', 'patience', 'inspector', 'minutes', 'reform',
      ...['photocopieuse', 'attente', 'identite', 'cafe', 'a38', 'plante', 'archives'].map((id) => 'room.' + id));
    s.run.earned = E.reformMin(s) / 2;
    expect(E.nextUp(s)).toMatchObject({ key: 'reform', part: 0.5 });
    s.run.earned = E.reformMin(s);
    expect(E.nextUp(s)).toBeNull();
  });
});
