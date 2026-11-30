export type Locale = "th" | "en";

export interface LocalizedText {
  th: string;
  en: string;
}

export const BIBLE_VERSION_CODES = [
  "TH1971",
  "THSV11",
  "ESV",
  "NIV",
] as const;

export type BibleVersionCode = (typeof BIBLE_VERSION_CODES)[number];

export const DEFAULT_BIBLE_VERSION: Record<Locale, BibleVersionCode> = {
  th: "TH1971",
  en: "ESV",
};

export const CANONICAL_BOOK_IDS = [
  "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
  "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
  "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
  "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL",
  "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH",
  "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS",
  "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV",
] as const;

export type BookId = (typeof CANONICAL_BOOK_IDS)[number];

export interface ScriptureRef {
  bookId: BookId;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
}

export type HeroArchetypeId =
  | "worshipper"
  | "intercessor"
  | "messenger"
  | "servant_builder";

export type CardId =
  | "david"
  | "esther"
  | "daniel"
  | "peter"
  | "paul"
  | "nehemiah"
  | "moses"
  | "ruth"
  | "joshua"
  | "hannah"
  | "elijah"
  | "mary";

export type BossId =
  | "goliath_of_doubt"
  | "walls_of_fear"
  | "storm_of_anxiety"
  | "wilderness_fatigue";

export type MascotId =
  | "chai_beaver"
  | "eli_dove"
  | "mimi_lamb"
  | "toby_beaver";

export type RelicId =
  | "shield_of_faith"
  | "davids_sling"
  | "oil_lamp"
  | "scroll_of_wisdom";

export type BasicTileType =
  | "prayer_tent"
  | "worship_camp"
  | "word_scroll"
  | "fellowship_fire"
  | "water_dam"
  | "garden_plot";

export type MergedLandmarkType =
  | "upper_room"
  | "lighthouse_tower"
  | "agape_feast_hall"
  | "youth_cell_hub"
  | "sanctuary_amphitheater";

export type CardKeyword =
  | "Battlecry"
  | "Taunt"
  | "Shield"
  | "Heal"
  | "Inspire"
  | "Discover";

export type QuizFormat = "MCQ_4" | "TRUE_FALSE";

export type QuizBuffType =
  | "ELIMINATE_TWO"
  | "EXTEND_TIMER"
  | "REVEAL_SCRIPTURE_HINT"
  | "SECOND_CHANCE"
  | "DOUBLE_SPIRIT_NEXT";

export type QuestionType = "QUIZ_CLASH" | "DAILY_CIPHER" | "SERMON_ECHO";

export type ApprovalStatus = "PENDING" | "APPROVED";

export type OverrideMode =
  | "AUTO"
  | "FORCE_OPEN"
  | "FORCE_WORSHIP_LOCK"
  | "FORCE_AT_HOME";

export type SanctuaryWindowStatus =
  | "AT_HOME"
  | "SANCTUARY_OPEN"
  | "WORSHIP_LOCK";

export type AgeGroup = "UNDER_20" | "ADULT";

export type UserRole = "YOUTH" | "LEADER";

export type BattleMode = "PVE" | "PVP_SHARED_BOSS" | "SPARRING";

export type MatchStatus =
  | "ACTIVE"
  | "PAUSED_WORSHIP"
  | "FINISHED"
  | "ABANDONED";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface SanctuaryScheduleRule {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  windowMode: Exclude<SanctuaryWindowStatus, "AT_HOME">;
  labelI18n: LocalizedText;
  isEnabled: boolean;
}

export interface SanctuaryWindowEvaluation {
  status: SanctuaryWindowStatus;
  activeLabel: LocalizedText | null;
  nextOpenAtUtc: Date | null;
}

export interface LampOilState {
  lampOil: number;
  lastOilResetDate: string;
  lastActiveDate: string;
}

export interface LampOilResolution {
  lampOil: number;
  resetDateBkk: string;
  activeDateBkk: string;
  graceReturnDaysAway: number | null;
  isSabbathRest: boolean;
}

export type SpendOilMode = BattleMode | "RAID";

export interface SpendOilResult {
  ok: boolean;
  nextOil: number;
  sabbathTriggered: boolean;
}

export interface BookEntry {
  name: string;
  abbr: string;
}

export interface BiblePack {
  versionCode: BibleVersionCode;
  locale: Locale;
  displayName: string;
  refTemplate: string;
  books: Record<BookId, BookEntry>;
}

export interface QuestionRecord {
  id: string;
  type: QuestionType;
  format: QuizFormat;
  prompt: LocalizedText;
  options: LocalizedText[];
  correctIndex: number;
  scriptureRef: ScriptureRef;
  weekNumber: number | null;
  weeklyFocusId: string | null;
  approvalStatus: ApprovalStatus;
}

export interface ClientQuestionPayload {
  id: string;
  format: QuizFormat;
  prompt: string;
  options: string[];
  maskedIndices: number[];
  bookChapterHint: string | null;
  activeBuffs: QuizBuffType[];
  issuedAtMs: number;
  deadlineAtMs: number;
}

export type QuizSpeedTier = "FAST" | "NORMAL" | "MISS";

export interface QuizGradeResult {
  questionId: string;
  isCorrect: boolean;
  isTimeout: boolean;
  elapsedMs: number;
  speedTier: QuizSpeedTier;
  nextCombo: number;
  spiritGain: number;
  missedScriptureRef: ScriptureRef | null;
  consumedBuffs: QuizBuffType[];
}

export type TurnRelicAward = "P1" | "P2" | "TIE_BLESSING" | "NONE";

export type BattlePhase =
  | "QUIZ_CLASH"
  | "CARD_PHASE"
  | "PAUSED_WORSHIP"
  | "FINISHED";

export type PlayerSide = "P1" | "P2";

export interface BoardUnit {
  instanceId: string;
  cardId: CardId | "helper_beaver";
  name: LocalizedText;
  atk: number;
  tempAtkBonus: number;
  hp: number;
  maxHp: number;
  keyword: CardKeyword;
  hasShield: boolean;
  isAwakened: boolean;
}

export interface BossBarrier {
  instanceId: string;
  hp: number;
  maxHp: number;
}

export interface PlayerLaneInit {
  userId: string;
  heroId: HeroArchetypeId;
  deckCardIds: CardId[];
  awakenedCardIds: CardId[];
  hasSwordCarrier: boolean;
}

export interface PlayerLaneState {
  userId: string;
  heroId: HeroArchetypeId;
  heroHp: number;
  heroMaxHp: number;
  heroArmor: number;
  mana: number;
  maxMana: number;
  spiritGauge: number;
  isTransformed: boolean;
  transformTurnsLeft: number;
  usedHeroPowerThisTurn: boolean;
  nextCardCostDiscount: number;
  nextAttackBonus: number;
  combo: number;
  hasSwordCarrier: boolean;
  awakenedCardIds: CardId[];
  deck: CardId[];
  hand: CardId[];
  board: BoardUnit[];
  pendingQuizBuffs: QuizBuffType[];
  activeQuizBuffs: QuizBuffType[];
  lastQuizResult: QuizGradeResult | null;
  quizFastThisTurn: boolean;
  heldRelic: RelicId | null;
  bossHp: number;
  bossMaxHp: number;
  bossShield: number;
  bossBarriers: BossBarrier[];
  totalBossDamageDealt: number;
  missedReferences: ScriptureRef[];
  readyForCombat: boolean;
}

export interface BattleState {
  mode: BattleMode;
  bossId: BossId;
  turn: number;
  phase: BattlePhase;
  pausedFromPhase: Exclude<BattlePhase, "PAUSED_WORSHIP" | "FINISHED"> | null;
  pausedRemainingMs: number | null;
  phaseIssuedAtMs: number;
  phaseDeadlineAtMs: number | null;
  rngState: number;
  quizQuestions: QuestionRecord[];
  currentQuizIndex: number;
  currentRelic: RelicId | null;
  relicAwardedTo: TurnRelicAward | null;
  players: {
    P1: PlayerLaneState;
    P2: PlayerLaneState | null;
  };
  winnerSide: PlayerSide | "DRAW" | "BOSS" | null;
}

export type BattleAction =
  | { type: "SUBMIT_ANSWER"; side: PlayerSide; choiceIndex: number | null }
  | { type: "PLAY_CARD"; side: PlayerSide; cardId: CardId }
  | { type: "USE_HERO_POWER"; side: PlayerSide; targetInstanceId?: string }
  | { type: "TRIGGER_TRANSFORM"; side: PlayerSide }
  | { type: "READY_PHASE"; side: PlayerSide }
  | { type: "PAUSE_FOR_WORSHIP" }
  | { type: "RESUME_FROM_WORSHIP" }
  | { type: "TICK" };

export interface BattleDomainEvent {
  type:
    | "QUIZ_GRADED"
    | "RELIC_AWARDED"
    | "CARD_PLAYED"
    | "HERO_POWER_USED"
    | "TRANSFORM_ACTIVATED"
    | "COMBAT_RESOLVED"
    | "PAUSED_WORSHIP"
    | "RESUMED_WORSHIP"
    | "MATCH_FINISHED";
  turn: number;
  side?: PlayerSide;
  detail?: Record<string, unknown>;
}

export interface RaidParticipantState {
  userId: string;
  heroId: HeroArchetypeId;
  currentHp: number;
  maxHp: number;
  isInterceding: boolean;
  combo: number;
  hasSwordCarrier: boolean;
  hasElderBlessing: boolean;
}

export interface RaidRoundSubmission {
  userId: string;
  choiceIndex: number | null;
  elapsedMs: number;
  cardDamage: number;
  teamHeal: number;
}

export interface RaidRoundInput {
  bossId: BossId;
  round: number;
  bossCurrentHp: number;
  bossMaxHp: number;
  participants: RaidParticipantState[];
  submissions: RaidRoundSubmission[];
  correctIndex: number;
  upperRoomBonusPct?: number;
  amphitheaterBonusPct?: number;
}

export interface RaidStepResult {
  nextBossHp: number;
  nextRound: number;
  unityMiracleTriggered: boolean;
  correctRatio: number;
  totalDamageDealt: number;
  nextParticipants: RaidParticipantState[];
  outcome: "ONGOING" | "VICTORY" | "ENDED";
}

export interface HexCoord {
  q: number;
  r: number;
}

export interface IslandTileState {
  q: number;
  r: number;
  tileType: BasicTileType | MergedLandmarkType;
  isMerged: boolean;
  contributorIds: string[];
  isUnityHalo: boolean;
  weekKey: string;
}

export interface MergeRecipe {
  id: MergedLandmarkType;
  name: LocalizedText;
  ingredients: BasicTileType[];
  wellbeingBonus: number;
  xpReward: number;
  effectDesc: LocalizedText;
}

export interface MergeHint {
  q: number;
  r: number;
  targetLandmark: MergedLandmarkType;
  missingTile: BasicTileType;
}

export interface IslandPlaceResult {
  ok: boolean;
  reason?: string;
  nextGrid: IslandTileState[];
  mergedLandmark: MergedLandmarkType | null;
  consumedCoords: HexCoord[];
  unityHaloGranted: boolean;
  xpAwarded: number;
  wellbeingScore: number;
}
