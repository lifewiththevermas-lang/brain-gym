import type { LocaleCode } from '../../types/cognitive';
import type {
  IqOption,
  IqQuestion,
  MatrixCellSpec,
  MatrixFill,
  MatrixPrimitive,
  MatrixShape,
} from '../../types/iq';

const SHAPES: MatrixShape[] = ['circle', 'square', 'triangle', 'diamond', 'plus', 'star'];
const FILLS: MatrixFill[] = ['outline', 'striped', 'solid'];
const COLORS = ['#0D9488', '#4F46E5', '#0F172A', '#D97706'];
const PRIMITIVE_POOL: MatrixPrimitive['kind'][] = [
  'h-line',
  'v-line',
  'diag-a',
  'diag-b',
  'dot-tl',
  'dot-tr',
  'dot-bl',
  'dot-br',
  'center-ring',
  'border-box',
];

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function serializeMatrixCell(cell: MatrixCellSpec): string {
  if (cell.mode === 'primitives') {
    const sorted = [...(cell.primitives ?? [])].sort().join(',');
    return `P:${cell.color ?? ''}:${sorted}`;
  }
  const rot = (((cell.rotation ?? 0) % 360) + 360) % 360;
  return `S:${cell.shape}:${cell.count ?? 1}:${cell.fill ?? 'solid'}:${rot}:${cell.size ?? 'md'}:${cell.color ?? ''}`;
}

function buildSixUniqueMatrixOptions(
  answer: MatrixCellSpec,
  distractorCandidates: MatrixCellSpec[]
): { options: IqOption[]; correctIndex: number } {
  const ansKey = serializeMatrixCell(answer);
  const seen = new Set<string>([ansKey]);
  const distractors: MatrixCellSpec[] = [];

  for (const cand of distractorCandidates) {
    if (distractors.length >= 5) break;
    const k = serializeMatrixCell(cand);
    if (!seen.has(k)) {
      seen.add(k);
      distractors.push(cand);
    }
  }

  // Fallback synthesis guaranteeing 6 strictly unique options
  let guard = 0;
  while (distractors.length < 5 && guard < 120) {
    guard += 1;
    let fallback: MatrixCellSpec;
    if (answer.mode === 'primitives') {
      const subset = shuffle(PRIMITIVE_POOL).slice(0, 1 + (guard % 4));
      fallback = { mode: 'primitives', primitives: subset, color: answer.color ?? '#4F46E5' };
    } else {
      fallback = {
        mode: 'shapes',
        shape: SHAPES[(guard + Math.floor(Math.random() * SHAPES.length)) % SHAPES.length],
        count: 1 + (guard % 4),
        fill: FILLS[guard % FILLS.length],
        rotation: ((guard * 45) % 360),
        size: (['sm', 'md', 'lg'] as const)[guard % 3],
        color: answer.color ?? '#0D9488',
      };
    }
    const k = serializeMatrixCell(fallback);
    if (!seen.has(k)) {
      seen.add(k);
      distractors.push(fallback);
    }
  }

  const all = shuffle([
    { spec: answer, isCorrect: true },
    ...distractors.slice(0, 5).map((spec) => ({ spec, isCorrect: false })),
  ]);

  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const correctIndex = all.findIndex((item) => item.isCorrect);
  return {
    options: all.map((item, idx) => ({
      id: labels[idx]!,
      matrixCell: item.spec,
    })),
    correctIndex,
  };
}

/** 1. Single-Rule Progression (Count, Size, or Shading step across each row) */
function buildProgressionMatrix(level: number): IqQuestion {
  const rowShapes = shuffle(SHAPES).slice(0, 3);
  const color = pickRandom(COLORS);
  const subtype = Math.random() < 0.5 ? 'count' : 'fill';

  const cells: Array<MatrixCellSpec | null> = [];
  if (subtype === 'count') {
    const startCounts = level >= 4 ? [1, 2, 1] : [1, 1, 1];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push({
          mode: 'shapes',
          shape: rowShapes[r],
          count: Math.min(4, startCounts[r]! + c),
          fill: FILLS[r % 3],
          size: 'md',
          color,
        });
      }
    }
  } else {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push({
          mode: 'shapes',
          shape: rowShapes[r],
          count: 1 + (r % 2),
          fill: FILLS[c]!,
          size: (['sm', 'md', 'lg'] as const)[c],
          color,
        });
      }
    }
  }

  const answer = cells[8]!;
  cells[8] = null;

  const distractors: MatrixCellSpec[] = [
    { ...answer, count: Math.max(1, ((answer.count ?? 1) % 4) + 1) },
    { ...answer, count: Math.max(1, (answer.count ?? 2) - 1) },
    { ...answer, shape: rowShapes[0] },
    { ...answer, shape: rowShapes[1] },
    { ...answer, fill: FILLS[(FILLS.indexOf(answer.fill ?? 'solid') + 1) % 3] },
    { ...answer, fill: FILLS[(FILLS.indexOf(answer.fill ?? 'solid') + 2) % 3] },
    { ...answer, size: answer.size === 'lg' ? 'sm' : 'lg' },
  ];

  const { options, correctIndex } = buildSixUniqueMatrixOptions(answer, distractors);

  return {
    id: uid('mat_prog'),
    pillar: 'fluid',
    level,
    prompt: 'Which tile completes the 3×3 pattern matrix?',
    subPrompt: 'Identify the consistent horizontal progression across each row.',
    visual: { kind: 'matrix', cells, ruleFamily: 'progression' },
    options,
    correctIndex,
    explanation: {
      ruleFamily: 'Single-Rule Progression',
      summary:
        subtype === 'count'
          ? `Each row uses one shape and adds +1 item moving left to right, finishing with ${answer.count} ${answer.shape}s.`
          : `Each row keeps one shape while shading and size progress left-to-right (outline small → striped medium → solid large).`,
      steps:
        subtype === 'count'
          ? [
              `Row 1 (${rowShapes[0]}): item count steps up +1 from left to right.`,
              `Row 2 (${rowShapes[1]}): follows the exact same +1 count progression.`,
              `Row 3 (${rowShapes[2]}): continues the pattern to ${answer.count} ${answer.shape}s with ${answer.fill} shading.`,
            ]
          : [
              `Row 1 (${rowShapes[0]}): progresses outline → striped → solid and grows small → medium → large.`,
              `Row 2 (${rowShapes[1]}): repeats the exact shading & size progression.`,
              `Row 3 (${rowShapes[2]}): column 3 requires a large solid ${rowShapes[2]}.`,
            ],
      rowHighlights: [
        `Row 1 establishes the left-to-right ${subtype === 'count' ? '+1 count' : 'shading & size'} rule`,
        `Row 2 confirms the rule applies independently of shape`,
        `Row 3 applies the rule to ${rowShapes[2]} to produce the missing tile`,
      ],
    },
  };
}

/** 2. Dual-Rule Separation (Independent row rule + column rule) */
function buildDualRuleMatrix(level: number): IqQuestion {
  const rowShapes = shuffle(SHAPES).slice(0, 3);
  const colFills = shuffle(FILLS);
  const colCounts = [1, 2, 3];
  const color = pickRandom(COLORS);

  const cells: Array<MatrixCellSpec | null> = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push({
        mode: 'shapes',
        shape: rowShapes[(r + c) % 3], // Latin-square shape cycling!
        count: colCounts[c],
        fill: colFills[r],
        size: 'md',
        color,
      });
    }
  }

  const answer = cells[8]!;
  cells[8] = null;

  const distractors: MatrixCellSpec[] = [
    { ...answer, shape: rowShapes[0] },
    { ...answer, shape: rowShapes[1] },
    { ...answer, fill: colFills[0] },
    { ...answer, fill: colFills[1] },
    { ...answer, count: 2 },
    { ...answer, count: 1 },
  ];

  const { options, correctIndex } = buildSixUniqueMatrixOptions(answer, distractors);

  return {
    id: uid('mat_dual'),
    pillar: 'fluid',
    level,
    prompt: 'Which tile satisfies BOTH the row and column rules?',
    subPrompt: 'Track shape distribution, shading, and item count independently.',
    visual: { kind: 'matrix', cells, ruleFamily: 'dual-rule' },
    options,
    correctIndex,
    explanation: {
      ruleFamily: 'Dual-Rule Separation',
      summary: `Row shading stays constant (${answer.fill}), column count increments 1 → 2 → 3, and every row contains each of the 3 shapes exactly once.`,
      steps: [
        `Shape rule: Each row contains one ${rowShapes[0]}, one ${rowShapes[1]}, and one ${rowShapes[2]}. Row 3 is missing ${answer.shape}.`,
        `Row shading rule: All tiles in Row 3 use ${answer.fill} fill.`,
        `Column count rule: Column 3 always contains ${answer.count} items.`,
      ],
      rowHighlights: [
        `Row 1 uses ${colFills[0]} fill with counts 1 → 2 → 3 and all 3 unique shapes`,
        `Row 2 uses ${colFills[1]} fill with counts 1 → 2 → 3 and shifted shapes`,
        `Row 3 needs ${colFills[2]} fill, count 3, and the remaining shape (${answer.shape})`,
      ],
    },
  };
}

/** 3. Overlay / Construction (Row Col 1 + Col 2 combine into Col 3) */
function buildOverlayMatrix(level: number): IqQuestion {
  const color = pickRandom(COLORS);
  const pool = shuffle(PRIMITIVE_POOL);
  const rows: Array<[MatrixPrimitive['kind'][], MatrixPrimitive['kind'][], MatrixPrimitive['kind'][]]> = [];

  for (let r = 0; r < 3; r++) {
    const aCount = level >= 6 ? 2 : 1;
    const bCount = level >= 4 ? 2 : 1;
    const picked = shuffle(pool);
    const a = picked.slice(0, aCount);
    const b = picked.slice(aCount, aCount + bCount);
    const combined = Array.from(new Set([...a, ...b]));
    rows.push([a, b, combined]);
  }

  const cells: Array<MatrixCellSpec | null> = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push({
        mode: 'primitives',
        primitives: rows[r]![c],
        color,
      });
    }
  }

  const answer = cells[8]!;
  cells[8] = null;

  const r3a = rows[2]![0];
  const r3b = rows[2]![1];
  const ansPrims = answer.primitives ?? [];

  const distractors: MatrixCellSpec[] = [
    { mode: 'primitives', primitives: r3a, color },
    { mode: 'primitives', primitives: r3b, color },
    { mode: 'primitives', primitives: ansPrims.slice(0, Math.max(1, ansPrims.length - 1)), color },
    {
      mode: 'primitives',
      primitives: Array.from(new Set([...ansPrims, PRIMITIVE_POOL.find((p) => !ansPrims.includes(p))!])),
      color,
    },
    { mode: 'primitives', primitives: rows[0]![2], color },
    { mode: 'primitives', primitives: rows[1]![2], color },
  ];

  const { options, correctIndex } = buildSixUniqueMatrixOptions(answer, distractors);

  return {
    id: uid('mat_overlay'),
    pillar: 'fluid',
    level,
    prompt: 'Which tile completes the visual construction matrix?',
    subPrompt: 'Observe how the first two columns combine to form the third column.',
    visual: { kind: 'matrix', cells, ruleFamily: 'overlay' },
    options,
    correctIndex,
    explanation: {
      ruleFamily: 'Overlay / Visual Addition',
      summary: 'Superimposing Column 1 onto Column 2 builds Column 3 — every mark from both tiles appears together.',
      steps: [
        'Row 1: Combining Column 1 and Column 2 overlays all marks into Column 3.',
        'Row 2: Confirms the exact same visual union rule.',
        'Row 3: Overlay Column 1 and Column 2 together without dropping any segment or dot.',
      ],
      rowHighlights: [
        'Row 1: Col 1 + Col 2 = Col 3 (all strokes & dots combined)',
        'Row 2: Col 1 + Col 2 = Col 3 (rule confirmed)',
        'Row 3: Combine Col 1 + Col 2 to construct the exact answer',
      ],
    },
  };
}

/** 4. XOR / Subtraction Logic (Shared elements cancel out in Column 3) */
function buildXorMatrix(level: number): IqQuestion {
  const color = pickRandom(COLORS);
  const rows: Array<[MatrixPrimitive['kind'][], MatrixPrimitive['kind'][], MatrixPrimitive['kind'][]]> = [];

  for (let r = 0; r < 3; r++) {
    const picked = shuffle(PRIMITIVE_POOL);
    const shared = picked.slice(0, level >= 7 ? 2 : 1);
    const onlyA = picked.slice(2, 3);
    const onlyB = picked.slice(3, level >= 5 ? 5 : 4);
    const a = [...shared, ...onlyA];
    const b = [...shared, ...onlyB];
    const xor = [...onlyA, ...onlyB];
    rows.push([a, b, xor]);
  }

  const cells: Array<MatrixCellSpec | null> = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push({
        mode: 'primitives',
        primitives: rows[r]![c],
        color,
      });
    }
  }

  const answer = cells[8]!;
  cells[8] = null;

  const r3a = rows[2]![0];
  const r3b = rows[2]![1];
  const unionR3 = Array.from(new Set([...r3a, ...r3b]));
  const sharedR3 = r3a.filter((x) => r3b.includes(x));

  const distractors: MatrixCellSpec[] = [
    { mode: 'primitives', primitives: unionR3, color }, // Classic overlay lure!
    { mode: 'primitives', primitives: sharedR3, color }, // Intersection lure!
    { mode: 'primitives', primitives: r3a, color },
    { mode: 'primitives', primitives: r3b, color },
    { mode: 'primitives', primitives: rows[0]![2], color },
    { mode: 'primitives', primitives: rows[1]![2], color },
  ];

  const { options, correctIndex } = buildSixUniqueMatrixOptions(answer, distractors);

  return {
    id: uid('mat_xor'),
    pillar: 'fluid',
    level,
    prompt: 'Which tile completes the cancellation (XOR) matrix?',
    subPrompt: 'Compare shared vs. unique elements between Column 1 and Column 2.',
    visual: { kind: 'matrix', cells, ruleFamily: 'xor' },
    options,
    correctIndex,
    explanation: {
      ruleFamily: 'XOR / Cancellation Logic',
      summary: 'Elements present in BOTH Column 1 and Column 2 cancel out; only non-overlapping elements remain in Column 3.',
      steps: [
        'Row 1: Shared line/dot vanishes in Column 3, while unique elements survive.',
        'Row 2: Confirms shared marks cancel out (XOR operation).',
        'Row 3: Cancel the shared mark(s) between Col 1 & Col 2 and keep only the unique elements.',
      ],
      rowHighlights: [
        'Row 1: Shared mark cancels out → only unique marks stay in Col 3',
        'Row 2: Same XOR cancellation verified across new elements',
        'Row 3: Remove overlapping elements between Col 1 & Col 2',
      ],
    },
  };
}

/** 5. Rotation & Reflection Matrix (Consistent 45° or 90° rotation step) */
function buildRotationMatrix(level: number): IqQuestion {
  const rotShapes: MatrixShape[] = ['triangle', 'diamond', 'plus', 'star'];
  const rowShapes = shuffle(rotShapes).slice(0, 3);
  const stepDeg = level >= 5 ? 45 : 90;
  const startAngles = [0, stepDeg, stepDeg * 2];
  const color = pickRandom(COLORS);

  const cells: Array<MatrixCellSpec | null> = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push({
        mode: 'shapes',
        shape: rowShapes[r],
        count: 1,
        fill: FILLS[(r + c) % 3],
        rotation: (startAngles[r]! + c * stepDeg) % 360,
        size: 'lg',
        color,
      });
    }
  }

  const answer = cells[8]!;
  cells[8] = null;

  const ansRot = answer.rotation ?? 0;
  const distractors: MatrixCellSpec[] = [
    { ...answer, rotation: (ansRot + 90) % 360 },
    { ...answer, rotation: (ansRot + 180) % 360 },
    { ...answer, rotation: (ansRot + 270) % 360 },
    { ...answer, rotation: (ansRot + 45) % 360 },
    { ...answer, fill: FILLS[(FILLS.indexOf(answer.fill ?? 'solid') + 1) % 3] },
    { ...answer, shape: rowShapes[0] },
  ];

  const { options, correctIndex } = buildSixUniqueMatrixOptions(answer, distractors);

  return {
    id: uid('mat_rot'),
    pillar: 'fluid',
    level,
    prompt: 'Which tile continues the rotation & shading pattern?',
    subPrompt: 'Track both the clockwise angular step and the shading cycle.',
    visual: { kind: 'matrix', cells, ruleFamily: 'rotation' },
    options,
    correctIndex,
    explanation: {
      ruleFamily: `Rotation & Shading (+${stepDeg}° Step)`,
      summary: `Each tile rotates +${stepDeg}° clockwise moving left-to-right while shading cycles outline → striped → solid.`,
      steps: [
        `Row 1 (${rowShapes[0]}): rotates +${stepDeg}° clockwise across each column.`,
        `Row 2 (${rowShapes[1]}): starts rotated +${stepDeg}° and steps +${stepDeg}° per column.`,
        `Row 3 (${rowShapes[2]}): reaches ${ansRot}° clockwise with ${answer.fill} fill.`,
      ],
      rowHighlights: [
        `Row 1 establishes +${stepDeg}° clockwise rotation & shading shift`,
        `Row 2 confirms the exact angular and fill cycle`,
        `Row 3 rotates to ${ansRot}° with ${answer.fill} shading`,
      ],
    },
  };
}

export function generateMatrixQuestion(
  level: number,
  forceFamily?: number,
  locale: LocaleCode = 'en'
): IqQuestion {
  const clamped = Math.max(1, Math.min(10, Math.round(level)));
  const familyIndex =
    forceFamily !== undefined
      ? forceFamily % 5
      : clamped <= 2
        ? pickRandom([0, 2, 4])
        : clamped <= 5
          ? pickRandom([0, 1, 2, 4])
          : pickRandom([1, 2, 3, 4]);

  const raw =
    familyIndex === 0
      ? buildProgressionMatrix(clamped)
      : familyIndex === 1
        ? buildDualRuleMatrix(clamped)
        : familyIndex === 2
          ? buildOverlayMatrix(clamped)
          : familyIndex === 3
            ? buildXorMatrix(clamped)
            : buildRotationMatrix(clamped);

  if (locale !== 'hi') return raw;

  const hiMap: Record<
    number,
    {
      prompt: string;
      subPrompt: string;
      ruleFamily: string;
      summary: string;
      steps: string[];
      rowHighlights: [string, string, string];
    }
  > = {
    0: {
      prompt: '3×3 पैटर्न बॉक्स को पूरा करने वाला सही विकल्प कौन-सा है?',
      subPrompt: 'हर पंक्ति में बाएँ से दाएँ बढ़ने वाले नियम को पहचानें।',
      ruleFamily: 'एकल-नियम प्रगति (Progression)',
      summary: 'हर पंक्ति में एक ही आकार बाएँ से दाएँ क्रम में बढ़ता या बदलता है।',
      steps: [
        'पंक्ति 1: बाएँ से दाएँ गिनती या आकार-रंग एक निश्चित नियम से बदलता है।',
        'पंक्ति 2: वही नियम दूसरे आकार पर भी लागू होता है।',
        'पंक्ति 3: ठीक उसी नियम को आगे बढ़ाने पर सही उत्तर मिलता है।',
      ],
      rowHighlights: [
        'पंक्ति 1 बाएँ से दाएँ बदलने वाला मुख्य नियम दिखाती है',
        'पंक्ति 2 उसी नियम की पुष्टि करती है',
        'पंक्ति 3 में यही नियम लगाकर खाली खाना भरें',
      ],
    },
    1: {
      prompt: 'कौन-सा विकल्प पंक्ति और स्तंभ दोनों के नियमों को पूरा करता है?',
      subPrompt: 'आकार, रंग-भराव और गिनती — तीनों को अलग-अलग देखें।',
      ruleFamily: 'दोहरा नियम (Row + Column)',
      summary: 'हर पंक्ति में तीनों आकार एक-एक बार आते हैं, भराव समान रहता है और गिनती 1 → 2 → 3 बढ़ती है।',
      steps: [
        'आकार नियम: हर पंक्ति में तीनों अलग आकार एक-एक बार आते हैं।',
        'भराव नियम: पंक्ति 3 के सभी खानों में एक जैसा भराव रहता है।',
        'गिनती नियम: तीसरे स्तंभ (Column 3) में हमेशा 3 आकार होते हैं।',
      ],
      rowHighlights: [
        'पंक्ति 1: एक जैसा भराव, गिनती 1 → 2 → 3 और तीनों अलग आकार',
        'पंक्ति 2: दूसरे भराव के साथ वही 1 → 2 → 3 नियम',
        'पंक्ति 3: बचा हुआ आकार, पंक्ति 3 का भराव और 3 की गिनती चुनें',
      ],
    },
    2: {
      prompt: 'कौन-सा विकल्प इस जोड़ (Overlay) पैटर्न को पूरा करता है?',
      subPrompt: 'देखें कि पहले दो खाने मिलकर तीसरा खाना कैसे बनाते हैं।',
      ruleFamily: 'जोड़ / संयोजन नियम (Overlay)',
      summary: 'पहला स्तंभ और दूसरा स्तंभ आपस में मिलकर तीसरा स्तंभ बनाते हैं — दोनों के सभी चिह्न एक साथ आते हैं।',
      steps: [
        'पंक्ति 1: खाना 1 + खाना 2 के सभी चिह्न मिलकर खाना 3 बनाते हैं।',
        'पंक्ति 2: यही जोड़ने वाला नियम दोबारा दिखता है।',
        'पंक्ति 3: खाना 1 और खाना 2 को मिलाकर सही उत्तर चुनें।',
      ],
      rowHighlights: [
        'पंक्ति 1: खाना 1 + खाना 2 = खाना 3 (सभी चिह्न एक साथ)',
        'पंक्ति 2: यही जोड़ नियम पक्का होता है',
        'पंक्ति 3: दोनों खानों को मिलाकर खाली खाना पूरा करें',
      ],
    },
    3: {
      prompt: 'कौन-सा विकल्प समान चिह्न हटाने (XOR) के नियम को पूरा करता है?',
      subPrompt: 'खाना 1 और खाना 2 में जो चिह्न एक जैसे हैं, वे तीसरे में गायब हो जाते हैं।',
      ruleFamily: 'समान चिह्न हटाना (XOR नियम)',
      summary: 'जो रेखा या बिंदु खाना 1 और खाना 2 दोनों में हैं, वे कट जाते हैं; केवल अलग चिह्न खाना 3 में बचते हैं।',
      steps: [
        'पंक्ति 1: दोनों खानों में एक जैसा चिह्न कट जाता है और अलग चिह्न बचता है।',
        'पंक्ति 2: यही कटने (XOR) का नियम दोबारा लागू होता है।',
        'पंक्ति 3: समान चिह्न हटाएं और केवल बचे हुए अलग चिह्न वाला विकल्प चुनें।',
      ],
      rowHighlights: [
        'पंक्ति 1: एक जैसे चिह्न कट गए, सिर्फ अलग चिह्न बचे',
        'पंक्ति 2: यही XOR नियम दोबारा सत्यापित हुआ',
        'पंक्ति 3: खाना 1 और 2 के समान चिह्न हटाकर उत्तर पाएं',
      ],
    },
    4: {
      prompt: 'कौन-सा विकल्प घुमाव और भराव के क्रम को आगे बढ़ाता है?',
      subPrompt: 'घड़ी की दिशा में घुमाव और रंग-भराव के बदलाव पर ध्यान दें।',
      ruleFamily: 'घुमाव और भराव नियम (Rotation)',
      summary: 'हर खाने में आकार घड़ी की दिशा में बराबर कोण से घूमता है और भराव क्रम से बदलता है।',
      steps: [
        'पंक्ति 1: बाएँ से दाएँ आकार घड़ी की दिशा में घूमता जाता है।',
        'पंक्ति 2: ठीक वही घुमाव और भराव का क्रम दोहराया जाता है।',
        'पंक्ति 3: अगले घुमाव कोण और सही भराव वाला विकल्प चुनें।',
      ],
      rowHighlights: [
        'पंक्ति 1 घड़ी की दिशा में घुमाव और भराव नियम दिखाती है',
        'पंक्ति 2 वही घुमाव क्रम पक्का करती है',
        'पंक्ति 3 का अगला घुमाव और भराव ही सही उत्तर है',
      ],
    },
  };

  const localized = hiMap[familyIndex] ?? hiMap[0]!;
  return {
    ...raw,
    prompt: localized.prompt,
    subPrompt: localized.subPrompt,
    explanation: {
      ruleFamily: localized.ruleFamily,
      summary: localized.summary,
      steps: localized.steps,
      rowHighlights: localized.rowHighlights,
    },
  };
}
