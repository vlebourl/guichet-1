export type RoomId =
  | 'guichet' | 'attente' | 'photocopieuse' | 'identite' | 'a38' | 'cafe' | 'archives'
  | 'reclamations' | 'ferme' | 'tube' | 'commission' | 'derogation' | 'plante' | 'temps';
export type UpgradeId = 'affluence' | 'cadence' | 'patience' | 'reglement' | 'couloir' | 'bareme' | 'caisse';
export type LawId =
  | 'inertie' | 'fileunique' | 'mobilier' | 'article' | 'budget' | 'heuressup' | 'dejavu'
  | 'cautionnement' | 'botanique' | 'adjoint' | 'zele' | 'quatrieme' | 'jurisprudence' | 'plan';
export type DecreeId =
  | 'rectoverso' | 'numerisation' | 'zeropapier' | 'canicule' | 'greve' | 'journeeportes'
  | 'moquette' | 'horaires' | 'audit' | 'pontdemai' | 'cafegratuit' | 'signature';
export type VisitorId =
  | 'usager' | 'mamie' | 'presse' | 'etudiant' | 'touriste' | 'notaire' | 'philosophe' | 'fantome' | 'alien' | 'dieu';
/** Third prestige layer: physical constants, bought with quanta after each Big Bang, kept forever. */
export type ConstantId = 'planck' | 'lumiere' | 'entropie' | 'gravitation' | 'hasard' | 'inflation' | 'raccourci' | 'vide';
export type RuleId = 'aucune' | 'piliers' | 'escaliers' | 'norme' | 'veto' | 'vide' | 'boucle';

export interface RoomDef {
  id: RoomId;
  /** Chapter index (0-based) from which the room can be bought. */
  chapter: number;
  cost: number; growth: number;
  levelCost: number; levelGrowth: number;
  /** Base fee, scaled by the room type level. */
  fee: number;
  /** Added to the dossier thickness multiplier after the fee. */
  thick: number;
  /** Multiplies the thickness after the fee. */
  thickMul: number;
  /** Patience lost (positive) or restored (negative). */
  annoy: number;
  /** Fictional minutes wasted. */
  minutes: number;
  /** Decoration: takes a tile, acts on orthogonal neighbours, cannot be on the route. */
  passive?: boolean;
}
export interface Tile { room: RoomId }
export interface ChapterDef {
  id: number; rows: number; blocked: number[]; rule: RuleId;
  /** Minutes to waste within the chapter to be promoted. */
  goal: number;
  moneyMul: number; timeMul: number; costMul: number;
}
export interface VisitorDef { id: VisitorId; chapter: number; weight: number; patience: number; pay: number }
export interface UpgradeDef { id: UpgradeId; cost: number; growth: number; max: number; chapter: number }
export interface LawDef { id: LawId; cost: number; growth: number; max: number; chapter: number }

export interface ConstantDef { id: ConstantId; cost: number; growth: number; max: number }

export interface RunState {
  money: number; earned: number; seconds: number;
  /** COLS * rows cells, null = empty. */
  grid: (Tile | null)[];
  /** Ordered tile indices, entrance and exit excluded. A tile may appear several times. */
  route: number[];
  levels: Record<RoomId, number>;
  upgrades: Record<UpgradeId, number>;
  decrees: DecreeId[];
  /** Zeal gauge 0..1 and remaining boost seconds. */
  zeal: number; zealLeft: number;
  /** Remembered plan of the previous run (law "plan"), rebuilt as money allows. */
  blueprint?: { grid: (RoomId | null)[]; route: number[] };
}
export interface Stats {
  earned: number; minutes: number; visitors: number; cracks: number; taps: number;
  inspectors: number; reforms: number; playSeconds: number; longestRoute: number;
}
export interface DailyRecord { date: string; best: number; medal: number; route: number[] }
export interface Settings {
  lang: 'fr' | 'en'; sound: number; music: number; haptics: boolean; reducedMotion: boolean; dark: boolean;
}
export interface GameState {
  version: number;
  run: RunState;
  chapter: number;
  /** Minutes wasted since arriving in this chapter (survives reforms). */
  chapterMinutes: number;
  /** Universe number, starts at 1, +1 after each Big Bang. */
  universe: number;
  ended: boolean;
  cerfa: number; cerfaTotal: number;
  laws: Record<LawId, number>;
  quanta: number; quantaTotal: number;
  constants: Record<ConstantId, number>;
  /** Decrees offered for the next reform. */
  offer: DecreeId[];
  achievements: string[];
  daily: DailyRecord[];
  seen: string[];
  stats: Stats;
  settings: Settings;
  lastSeen: number;
  seed: number;
}

export interface StepResult {
  tile: number; room: RoomId;
  /** Patience remaining after the step. */
  patience: number;
  /** Money added by this step, excluding the corridor. */
  pay: number; corridor: number; thickness: number; minutes: number;
  dist: number; seenBefore: number;
  /** Short machine-readable reason when the room under- or over-performed. */
  note?: 'dejavu' | 'refused' | 'doubled' | 'veto' | 'afterveto' | 'norme' | 'nouveau';
}
export interface RouteResult {
  steps: StepResult[];
  /** Index of the step where the visitor cracks; steps.length = on the way to the exit; -1 = survives. */
  crackAt: number;
  value: number; minutes: number; patienceLeft: number; patienceMax: number;
}
/** Everything the route simulation needs, so the campaign and the daily puzzle share it. */
export interface RouteContext {
  rows: number; grid: (Tile | null)[]; blocked: number[]; rule: RuleId;
  /** Foreign physical law added on top of the chapter rule from universe 2 onwards. */
  extraRule?: RuleId;
  levels: Record<RoomId, number>;
  corridorFee: number; walkCost: number; annoyMul: number; dejaVu: number; plant: number;
  photoMul: number; feeMul: number; timeMul: number; crackKeep: number; cafeBoost: number;
}
export interface TypeOutcome { id: VisitorId; share: number; result: RouteResult; value: number; cracks: boolean }
export interface Derived {
  ctx: RouteContext; valid: boolean;
  patience: number; maxRoute: number;
  arrivals: number; capacity: number; flow: number;
  /** Tile limiting the flow, -1 when arrivals are the limit. */
  bottleneck: number;
  crackShare: number;
  /** The plain visitor walk, used for the route preview. */
  main: RouteResult;
  outcomes: TypeOutcome[];
  valuePerVisitor: number; minutesPerVisitor: number;
  income: number; minutesPerSec: number; tapValue: number;
}
