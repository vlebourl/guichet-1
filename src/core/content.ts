import type { ChapterDef, ConstantDef, ConstantId, DecreeId, LawDef, LawId, RoomDef, RoomId, ProjectDef, ProjectId, VisitorDef } from './types';

export const COLS = 5;
export const SAVE_VERSION = 2;
export const AGE_OF_UNIVERSE_MIN = 13.8e9 * 365.25 * 24 * 60;

const room = (r: Partial<RoomDef> & Pick<RoomDef, 'id' | 'chapter' | 'cost'>): RoomDef => ({
  growth: 1.9, levelCost: r.cost * 2, levelGrowth: 1.23, fee: 0, thick: 0, thickMul: 1, annoy: 3, minutes: 15, ...r,
});

export const ROOMS: Record<RoomId, RoomDef> = {
  guichet: room({ id: 'guichet', chapter: 0, cost: 10, growth: 1.7, levelCost: 28, fee: 1, thick: 0.1, annoy: 3, minutes: 20 }),
  attente: room({ id: 'attente', chapter: 0, cost: 60, growth: 2.6, annoy: -5, minutes: 90, fee: 1 }),
  photocopieuse: room({ id: 'photocopieuse', chapter: 0, cost: 250, growth: 3.2, fee: 4, thickMul: 1.5, annoy: 4, minutes: 15 }),
  identite: room({ id: 'identite', chapter: 0, cost: 900, growth: 2, fee: 5, thick: 0.05, annoy: 4, minutes: 25 }),
  a38: room({ id: 'a38', chapter: 0, cost: 4000, growth: 2.6, fee: 18, thick: 0.1, annoy: 6, minutes: 38 }),
  plante: room({ id: 'plante', chapter: 0, cost: 1500, growth: 3, annoy: 0, minutes: 0, passive: true }),
  cafe: room({ id: 'cafe', chapter: 0, cost: 6000, growth: 3, annoy: -4, minutes: 10, fee: 10, thickMul: 1.15 }),
  archives: room({ id: 'archives', chapter: 0, cost: 25000, growth: 2.4, fee: 6, thick: 0.1, annoy: 5, minutes: 240 }),
  reclamations: room({ id: 'reclamations', chapter: 1, cost: 2e5, growth: 2.4, fee: 4, annoy: 2, minutes: 45 }),
  ferme: room({ id: 'ferme', chapter: 2, cost: 1e6, growth: 4, fee: 3, thickMul: 1.6, annoy: 12, minutes: 480 }),
  tube: room({ id: 'tube', chapter: 3, cost: 5e6, growth: 2.2, fee: 1, thick: 0.15, annoy: 1, minutes: 2 }),
  commission: room({ id: 'commission', chapter: 3, cost: 4e7, growth: 3, fee: 6, thick: 0.1, annoy: 9, minutes: 1440 }),
  derogation: room({ id: 'derogation', chapter: 4, cost: 1e9, growth: 5, fee: 2, annoy: 5, minutes: 120 }),
  temps: room({ id: 'temps', chapter: 5, cost: 1e11, growth: 5, fee: 1, annoy: 6, minutes: 5000 }),
};
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];

/** Goals and multipliers are tuned with tools/balance.ts. */
export const CHAPTERS: ChapterDef[] = [
  { id: 0, rows: 4, blocked: [], rule: 'aucune', goal: 6e8, moneyMul: 1, timeMul: 1, costMul: 1 },
  { id: 1, rows: 5, blocked: [6, 13, 16], rule: 'piliers', goal: 5e10, moneyMul: 3, timeMul: 5, costMul: 1 },
  { id: 2, rows: 5, blocked: [], rule: 'escaliers', goal: 4e11, moneyMul: 10, timeMul: 14, costMul: 1 },
  { id: 3, rows: 6, blocked: [12, 17], rule: 'norme', goal: 3e13, moneyMul: 40, timeMul: 24, costMul: 1 },
  { id: 4, rows: 6, blocked: [], rule: 'veto', goal: 4.5e14, moneyMul: 200, timeMul: 190, costMul: 1 },
  { id: 5, rows: 7, blocked: [11, 13, 21, 23], rule: 'vide', goal: 3.8e15, moneyMul: 1000, timeMul: 760, costMul: 1 },
  { id: 6, rows: 7, blocked: [], rule: 'boucle', goal: AGE_OF_UNIVERSE_MIN, moneyMul: 5000, timeMul: 800, costMul: 1 },
];

export const VISITORS: VisitorDef[] = [
  { id: 'usager', chapter: 0, weight: 60, patience: 1, pay: 1 },
  { id: 'mamie', chapter: 0, weight: 14, patience: 1.8, pay: 0.8 },
  { id: 'presse', chapter: 0, weight: 14, patience: 0.45, pay: 3 },
  { id: 'etudiant', chapter: 0, weight: 12, patience: 1.2, pay: 0.5 },
  { id: 'touriste', chapter: 1, weight: 10, patience: 0.8, pay: 2 },
  { id: 'notaire', chapter: 2, weight: 6, patience: 1.4, pay: 4 },
  { id: 'philosophe', chapter: 3, weight: 4, patience: 4, pay: 1 },
  { id: 'fantome', chapter: 4, weight: 5, patience: 3, pay: 2 },
  { id: 'alien', chapter: 5, weight: 20, patience: 2, pay: 3 },
  { id: 'dieu', chapter: 6, weight: 3, patience: 0.5, pay: 40 },
];

const project = (
  id: ProjectId,
  chapter: number,
  /** Shown once this much has been taken in since the first day. */
  from: number,
  cost: number,
  effect: ProjectDef['effect'],
  amount: number
): ProjectDef => ({ id, chapter, from, cost, effect, amount });
export const PROJECTS: Record<ProjectId, ProjectDef> = {
  double: project('double', 0, 5000, 5000, 'stamp', 2),
  chaises: project('chaises', 0, 4e5, 5e4, 'patience', 8),
  bareme: project('bareme', 0, 8e5, 2e5, 'fee', 1.25),
  couloir: project('couloir', 0, 2.7e6, 4e5, 'corridor', 10),
  caisse: project('caisse', 0, 1.4e7, 1e6, 'keep', 0.2),
  carbone: project('carbone', 0, 2.2e7, 2e6, 'photo', 0.2),
  numeros: project('numeros', 0, 3.5e7, 4e6, 'calm', 0.85),
  fontaine: project('fontaine', 0, 8.5e7, 7e6, 'patience', 10),
  paraphe: project('paraphe', 0, 1.4e8, 1e7, 'fee', 1.5),
  certifie: project('certifie', 0, 2.6e8, 2e7, 'fee', 1.5),
  quintuple: project('quintuple', 0, 5e8, 4e7, 'stamp', 5),
  pendule: project('pendule', 0, 9e8, 6e7, 'minutes', 2),
  annexe: project('annexe', 1, 0, 1e7, 'patience', 10),
  tarif: project('tarif', 1, 0, 1e9, 'fee', 2),
  bancs: project('bancs', 1, 0, 1e10, 'calm', 0.85),
  peage: project('peage', 2, 0, 1e8, 'corridor', 200),
  duplicata: project('duplicata', 2, 0, 1e10, 'photo', 0.3),
  acompte: project('acompte', 2, 0, 1e11, 'keep', 0.2),
  horloge: project('horloge', 3, 0, 1e10, 'minutes', 2),
  majore: project('majore', 3, 0, 1e12, 'fee', 2),
  moquette: project('moquette', 3, 0, 1e13, 'walk', 0.6),
  salles: project('salles', 4, 0, 1e11, 'patience', 12),
  recours: project('recours', 4, 0, 1e13, 'fee', 2),
  minuit: project('minuit', 4, 0, 1e14, 'minutes', 2),
  redevance: project('redevance', 5, 0, 1e12, 'fee', 2),
  sieges: project('sieges', 5, 0, 1e14, 'patience', 15),
  retard: project('retard', 5, 0, 1e15, 'minutes', 2),
  infini: project('infini', 6, 0, 1e14, 'fee', 3),
  eternite: project('eternite', 6, 0, 1e15, 'minutes', 2),
  prescription: project('prescription', 6, 0, 1e16, 'keep', 0.15),
};
export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];

export const LAWS: Record<LawId, LawDef> = {
  inertie: { id: 'inertie', cost: 1, growth: 1.6, max: 50, chapter: 0 },
  mobilier: { id: 'mobilier', cost: 1, growth: 2, max: 15, chapter: 0 },
  budget: { id: 'budget', cost: 1, growth: 2.5, max: 10, chapter: 0 },
  plan: { id: 'plan', cost: 2, growth: 1, max: 1, chapter: 0 },
  fileunique: { id: 'fileunique', cost: 2, growth: 1.8, max: 25, chapter: 0 },
  heuressup: { id: 'heuressup', cost: 3, growth: 2, max: 8, chapter: 0 },
  article: { id: 'article', cost: 5, growth: 3, max: 8, chapter: 1 },
  adjoint: { id: 'adjoint', cost: 8, growth: 1, max: 1, chapter: 1 },
  botanique: { id: 'botanique', cost: 6, growth: 3, max: 4, chapter: 1 },
  zele: { id: 'zele', cost: 6, growth: 2.2, max: 8, chapter: 1 },
  cautionnement: { id: 'cautionnement', cost: 10, growth: 2.6, max: 6, chapter: 2 },
  dejavu: { id: 'dejavu', cost: 15, growth: 3, max: 5, chapter: 2 },
  quatrieme: { id: 'quatrieme', cost: 20, growth: 1, max: 1, chapter: 2 },
  jurisprudence: { id: 'jurisprudence', cost: 25, growth: 2.4, max: 12, chapter: 3 },
};
export const LAW_IDS = Object.keys(LAWS) as LawId[];

export const DECREES: DecreeId[] = [
  'rectoverso', 'numerisation', 'zeropapier', 'canicule', 'greve', 'journeeportes',
  'moquette', 'horaires', 'audit', 'pontdemai', 'cafegratuit', 'signature',
];

// Quanta and repeatable prices grow together across universes.
export const CONSTANTS: Record<ConstantId, ConstantDef> = {
  planck: { id: 'planck', cost: 1, growth: 2, max: Infinity },
  lumiere: { id: 'lumiere', cost: 2, growth: 2, max: Infinity },
  entropie: { id: 'entropie', cost: 2, growth: 2, max: Infinity },
  gravitation: { id: 'gravitation', cost: 4, growth: 2, max: 5 },
  hasard: { id: 'hasard', cost: 25, growth: 1, max: 1 },
  inflation: { id: 'inflation', cost: 3, growth: 2, max: 8 },
  raccourci: { id: 'raccourci', cost: 8, growth: 3, max: 5 },
  vide: { id: 'vide', cost: 2, growth: 2, max: 8 },
};
export const CONSTANT_IDS = Object.keys(CONSTANTS) as ConstantId[];
