export type IqPillar = 'fluid' | 'numerical' | 'verbal' | 'spatial' | 'working-memory';

export type IqMode = 'quick' | 'full' | 'practice' | 'weak-spot';

export type IqAgeBand = '8-15' | '16-17' | '18-50' | '51-60' | '61+';

export type MatrixShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'plus' | 'star';
export type MatrixFill = 'solid' | 'outline' | 'striped';

export interface MatrixPrimitive {
  kind: 'h-line' | 'v-line' | 'diag-a' | 'diag-b' | 'dot-tl' | 'dot-tr' | 'dot-bl' | 'dot-br' | 'center-ring' | 'border-box';
}

export interface MatrixCellSpec {
  mode: 'shapes' | 'primitives';
  // For 'shapes' mode
  shape?: MatrixShape;
  count?: number; // 1..4
  fill?: MatrixFill;
  rotation?: number; // degrees
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  // For 'primitives' mode (overlay / XOR)
  primitives?: MatrixPrimitive['kind'][];
}

export interface SpatialBlockSpec {
  gridSize: number;
  cells: Array<[number, number]>;
  angleDeg: number;
  mirrored?: boolean;
  accent?: string;
  variant: 'rotation' | 'paper-fold';
  // Paper-fold punched holes in 4x4 normalized unfolded paper
  punches?: Array<[number, number]>;
  foldLines?: Array<'vertical' | 'horizontal'>;
}

export type IqVisualPayload =
  | {
      kind: 'matrix';
      cells: Array<MatrixCellSpec | null>; // length 9, index 8 is null ('?')
      ruleFamily: 'progression' | 'dual-rule' | 'overlay' | 'xor' | 'rotation';
    }
  | {
      kind: 'sequence';
      tokens: string[];
      highlightIndices?: number[];
    }
  | {
      kind: 'spatial-reference';
      spec: SpatialBlockSpec;
    }
  | {
      kind: 'memory-flash';
      sequence: string;
      revealMs: number;
      instruction: string;
    }
  | {
      kind: 'pattern-scan';
      ruleText: string;
      sourceTokens: string[];
    };

export interface IqOption {
  id: string;
  label?: string;
  matrixCell?: MatrixCellSpec;
  spatialSpec?: SpatialBlockSpec;
}

export interface IqExplanation {
  ruleFamily: string;
  summary: string;
  steps: string[];
  rowHighlights?: [string, string, string];
}

export interface IqQuestion {
  id: string;
  pillar: IqPillar;
  level: number; // 1..10
  prompt: string;
  subPrompt?: string;
  visual?: IqVisualPayload;
  options: IqOption[]; // Always 6 unique options
  correctIndex: number; // 0..5
  explanation: IqExplanation;
}

export interface IqQuestionAttempt {
  question: IqQuestion;
  selectedIndex: number | null;
  isCorrect: boolean;
  reactionMs: number;
  bookmarked: boolean;
}

export interface IqSessionRecord {
  id: string;
  profileId: string;
  mode: IqMode;
  ageBand: IqAgeBand;
  score: number; // 0..100 normalized reasoning score
  estimatedIqCenter: number; // e.g., 112
  iqBandLow: number; // e.g., 105
  iqBandHigh: number; // e.g., 119
  marginOfError: number; // e.g., 10 (Quick) or 7 (Full)
  percentile: number; // 1..99
  accuracy: number; // 0..100
  avgReactionMs: number; // safely clamped 0..60000
  rtVariabilityMs: number;
  levelPlayed: number; // 1..10
  nextLevel: number; // 1..10
  levelReason?: string;
  pillarScores: Partial<Record<IqPillar, number>>;
  totalQuestions: number;
  correctCount: number;
  timestamp: number;
  isoTimestamp: string;
}
