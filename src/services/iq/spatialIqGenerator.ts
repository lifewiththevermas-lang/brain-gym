import type { LocaleCode } from '../../types/cognitive';
import type { IqOption, IqQuestion, SpatialBlockSpec } from '../../types/iq';

type Cell = [number, number];

function uid(): string {
  return `spa_${Math.random().toString(36).slice(2, 9)}`;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function normalizeCells(cells: Cell[]): Cell[] {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([r, c]): Cell => [r - minR, c - minC])
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
}

function serializeCells(cells: Cell[]): string {
  return normalizeCells(cells)
    .map(([r, c]) => `${r},${c}`)
    .join('|');
}

function rotate90(cells: Cell[]): Cell[] {
  const norm = normalizeCells(cells);
  const maxR = Math.max(...norm.map((c) => c[0]));
  return normalizeCells(norm.map(([r, c]) => [c, maxR - r]));
}

function mirrorH(cells: Cell[]): Cell[] {
  const norm = normalizeCells(cells);
  const maxC = Math.max(...norm.map((c) => c[1]));
  return normalizeCells(norm.map(([r, c]) => [r, maxC - c]));
}

function getAllRotKeys(cells: Cell[]): Set<string> {
  const keys = new Set<string>();
  let curr = normalizeCells(cells);
  for (let i = 0; i < 4; i++) {
    keys.add(serializeCells(curr));
    curr = rotate90(curr);
  }
  return keys;
}

function createChiralCluster(gridSize: number, blockCount: number): Cell[] {
  for (let attempt = 0; attempt < 90; attempt++) {
    const start: Cell = [Math.floor(gridSize / 2), Math.floor(gridSize / 2)];
    const chosen: Cell[] = [start];
    const used = new Set<string>([`${start[0]},${start[1]}`]);

    while (chosen.length < blockCount) {
      const base = chosen[Math.floor(Math.random() * chosen.length)]!;
      const dirs: Cell[] = (
        [
          [base[0] + 1, base[1]],
          [base[0] - 1, base[1]],
          [base[0], base[1] + 1],
          [base[0], base[1] - 1],
        ] as Cell[]
      ).filter(([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && !used.has(`${r},${c}`));
      if (dirs.length === 0) break;
      const pick = dirs[Math.floor(Math.random() * dirs.length)]!;
      chosen.push(pick);
      used.add(`${pick[0]},${pick[1]}`);
    }

    if (chosen.length < blockCount) continue;
    const rotKeys = getAllRotKeys(chosen);
    const mirKey = serializeCells(mirrorH(chosen));
    if (!rotKeys.has(mirKey) && rotKeys.size === 4) {
      return normalizeCells(chosen);
    }
  }

  const fallback: Cell[] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [0, 1],
    [0, 2],
  ];
  return normalizeCells(fallback.slice(0, blockCount));
}

function mutateCluster(base: Cell[], gridSize: number, forbidden: Set<string>): Cell[] {
  for (let attempt = 0; attempt < 60; attempt++) {
    const dropIdx = Math.floor(Math.random() * base.length);
    const rest = base.filter((_, idx) => idx !== dropIdx);
    const used = new Set(rest.map(([r, c]) => `${r},${c}`));
    const anchor = rest[Math.floor(Math.random() * rest.length)]!;
    const cands: Cell[] = (
      [
        [anchor[0] + 1, anchor[1]],
        [anchor[0] - 1, anchor[1]],
        [anchor[0], anchor[1] + 1],
        [anchor[0], anchor[1] - 1],
      ] as Cell[]
    ).filter(([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && !used.has(`${r},${c}`));
    if (cands.length === 0) continue;
    const next = normalizeCells([...rest, cands[Math.floor(Math.random() * cands.length)]!]);
    const k = serializeCells(next);
    if (!forbidden.has(k)) return next;
  }
  return mirrorH(base);
}

/** Variant A: 2D/3D-Style Block Cluster Mental Rotation (6 unique options) */
function buildBlockRotationQuestion(level: number, locale: LocaleCode = 'en'): IqQuestion {
  const hi = locale === 'hi';
  const gridSize = level <= 5 ? 4 : 5;
  const blockCount = Math.min(8, 5 + Math.floor(level / 3));
  const angles =
    level <= 3 ? [90, 180, 270] : level <= 6 ? [45, 90, 135, 225, 270] : [30, 45, 120, 135, 210, 315];

  const refCells = createChiralCluster(gridSize, blockCount);
  const targetAngle = angles[Math.floor(Math.random() * angles.length)]!;
  const mirrored = mirrorH(refCells);
  const rotKeys = getAllRotKeys(refCells);

  const answerSpec: SpatialBlockSpec = {
    gridSize,
    cells: refCells,
    angleDeg: targetAngle,
    accent: '#0D9488',
    variant: 'rotation',
  };

  const seenKeys = new Set<string>([`${serializeCells(refCells)}@${targetAngle}`]);
  const distractors: SpatialBlockSpec[] = [];

  // 3 mirrored fakes at distinct angles
  for (const ang of shuffle(angles)) {
    if (distractors.length >= 3) break;
    const key = `${serializeCells(mirrored)}@${ang}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      distractors.push({
        gridSize,
        cells: mirrored,
        angleDeg: ang,
        mirrored: true,
        accent: '#0D9488',
        variant: 'rotation',
      });
    }
  }

  // 2 mutated structural distractors
  const usedMutations = new Set<string>();
  let guard = 0;
  while (distractors.length < 5 && guard < 60) {
    guard += 1;
    const mutated = mutateCluster(refCells, gridSize, new Set([...rotKeys, ...usedMutations]));
    usedMutations.add(serializeCells(mutated));
    const ang = angles[guard % angles.length]!;
    const key = `${serializeCells(mutated)}@${ang}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      distractors.push({
        gridSize,
        cells: mutated,
        angleDeg: ang,
        accent: '#0D9488',
        variant: 'rotation',
      });
    }
  }

  const all = shuffle([
    { spec: answerSpec, isCorrect: true },
    ...distractors.slice(0, 5).map((spec) => ({ spec, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

  return {
    id: uid(),
    pillar: 'spatial',
    level,
    prompt: hi
      ? 'कौन-सी आकृति मुख्य ब्लॉक का सही घुमाया हुआ रूप है (बिना पलटे / mirror के)?'
      : 'Which figure is a true rotation of the reference block (no mirror flips)?',
    subPrompt: hi
      ? 'उलटे (mirror) और बदले हुए ब्लॉक विकल्पों को हटाएं।'
      : 'Eliminate mirrored fakes and shifted-block distractors.',
    visual: {
      kind: 'spatial-reference',
      spec: {
        gridSize,
        cells: refCells,
        angleDeg: 0,
        accent: '#4F46E5',
        variant: 'rotation',
      },
    },
    options: all.map((o, idx): IqOption => ({ id: labels[idx]!, spatialSpec: o.spec })),
    correctIndex: all.findIndex((o) => o.isCorrect),
    explanation: {
      ruleFamily: hi
        ? `आकार घुमाव (${targetAngle}° घड़ी की दिशा में)`
        : `Mental Rotation (${targetAngle}° Clockwise)`,
      summary: hi
        ? `विकल्प ${labels[all.findIndex((o) => o.isCorrect)]} मुख्य आकृति को ${targetAngle}° घड़ी की दिशा में घुमाने पर बिल्कुल सही मेल खाता है।`
        : `Option ${labels[all.findIndex((o) => o.isCorrect)]} preserves the exact handedness of the reference figure rotated ${targetAngle}° clockwise.`,
      steps: hi
        ? [
            'मुख्य आकृति के किसी एक कोने या बाहर निकले हिस्से को ध्यान में रखें।',
            'आकृति को कागज़ पर ही घड़ी की दिशा में घुमाएं — उसे पलटें नहीं।',
            `तीन विकल्प दर्पण (mirror) में उलटे हैं; केवल ${targetAngle}° वाला सही घुमाव मेल खाता है।`,
          ]
        : [
            'Anchor on the asymmetric hook/branch of the reference figure.',
            'Mentally rotate clockwise without flipping the figure over like a pancake.',
            `Three distractors are mirror-inverted fakes and two alter a block position; only the true ${targetAngle}° rotation aligns cleanly.`,
          ],
    },
  };
}

/** Variant B: Paper-Fold & Hole-Punch Symmetry Logic (6 unique unfolded patterns) */
function buildPaperFoldQuestion(level: number, locale: LocaleCode = 'en'): IqQuestion {
  const hi = locale === 'hi';
  const doubleFold = level >= 4;
  // Punch position in top-left quadrant (r in 0..1, c in 0..1) of a 4x4 paper
  const punchR = Math.floor(Math.random() * 2);
  const punchC = Math.floor(Math.random() * 2);

  const unfolded: Cell[] = [[punchR, punchC]];
  // Fold 1: Vertical fold (left onto right) -> mirror across vertical centerline (c -> 3 - c)
  unfolded.push([punchR, 3 - punchC]);
  if (doubleFold) {
    // Fold 2: Horizontal fold -> mirror across horizontal centerline (r -> 3 - r)
    unfolded.push([3 - punchR, punchC]);
    unfolded.push([3 - punchR, 3 - punchC]);
  }

  const serializePunches = (pts: Cell[]) =>
    [...pts]
      .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]))
      .map(([r, c]) => `${r},${c}`)
      .join('|');

  const ansKey = serializePunches(unfolded);
  const seen = new Set<string>([ansKey]);
  const distractorSets: Cell[][] = [];

  const candidateMutants: Cell[][] = [
    [[punchR, punchC], [3 - punchR, punchC]], // Wrong fold axis
    [[punchR, punchC], [3 - punchR, 3 - punchC]], // Diagonal symmetry lure
    [[1 - punchR, punchC], [1 - punchR, 3 - punchC], ...(doubleFold ? [[2 + punchR, punchC] as Cell, [2 + punchR, 3 - punchC] as Cell] : [])],
    [[punchR, 1 - punchC], [punchR, 2 + punchC], ...(doubleFold ? [[3 - punchR, 1 - punchC] as Cell, [3 - punchR, 2 + punchC] as Cell] : [])],
    [[0, 0], [0, 3], [3, 0]], // Missing corner
    [[1, 1], [1, 2], [2, 1], [2, 2]],
    [[0, 1], [1, 0], [2, 3], [3, 2]],
    [[0, 0], [1, 1], [2, 2], [3, 3]],
  ];

  for (const pts of candidateMutants) {
    if (distractorSets.length >= 5) break;
    const k = serializePunches(pts);
    if (!seen.has(k)) {
      seen.add(k);
      distractorSets.push(pts);
    }
  }

  const all = shuffle([
    { punches: unfolded, isCorrect: true },
    ...distractorSets.slice(0, 5).map((punches) => ({ punches, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

  return {
    id: uid(),
    pillar: 'spatial',
    level,
    prompt: hi
      ? doubleFold
        ? 'एक चौकोर कागज़ को पहले खड़ा फिर आड़ा आधा मोड़कर छेद किया गया है। पूरा खोलने पर कैसा पैटर्न दिखेगा?'
        : 'एक चौकोर कागज़ को बीच से खड़ा मोड़कर छेद किया गया है। खोलने पर कैसा पैटर्न दिखेगा?'
      : doubleFold
        ? 'A square sheet is folded in half vertically, then in half horizontally, and punched as shown. What pattern appears when fully unfolded?'
        : 'A square sheet is folded in half vertically and punched as shown. What pattern appears when unfolded?',
    visual: {
      kind: 'spatial-reference',
      spec: {
        gridSize: 4,
        cells: [],
        angleDeg: 0,
        variant: 'paper-fold',
        punches: [[punchR, punchC]],
        foldLines: doubleFold ? ['vertical', 'horizontal'] : ['vertical'],
      },
    },
    options: all.map(
      (o, idx): IqOption => ({
        id: labels[idx]!,
        spatialSpec: {
          gridSize: 4,
          cells: [],
          angleDeg: 0,
          variant: 'paper-fold',
          punches: o.punches,
          foldLines: doubleFold ? ['vertical', 'horizontal'] : ['vertical'],
        },
      })
    ),
    correctIndex: all.findIndex((o) => o.isCorrect),
    explanation: {
      ruleFamily: hi
        ? doubleFold
          ? 'दोहरा कागज़ मोड़ (4 सममित छेद)'
          : 'कागज़ मोड़ दर्पण सममिति'
        : doubleFold
          ? 'Double-Fold Paper Symmetry'
          : 'Single-Fold Reflection Symmetry',
      summary: hi
        ? doubleFold
          ? 'आड़ा और खड़ा खोलने पर छेद दोनों मध्य रेखाओं के पार प्रतिबिंबित होकर 4 बराबर छेद बनाते हैं।'
          : 'खड़ी मोड़ रेखा से खोलने पर दूसरी तरफ उसी ऊँचाई पर एक दर्पण छेद बनता है।'
        : doubleFold
          ? 'Unfolding horizontally then vertically reflects the punch symmetrically across BOTH centerlines, creating 4 symmetric holes.'
          : 'Unfolding across the vertical crease creates a mirror-image hole at the exact same height on the opposite half.',
      steps: hi
        ? doubleFold
          ? [
              `मुड़े हुए ऊपरी-बाएँ हिस्से (पंक्ति ${punchR + 1}, स्तंभ ${punchC + 1}) के छेद से शुरू करें।`,
              'पहले आड़ी मोड़ खोलें: नीचे-बाएँ हिस्से में ठीक सामने छेद बनेगा।',
              'फिर खड़ी मोड़ खोलें: दाएँ हिस्से में भी दोनों छेदों का प्रतिबिंब (कुल 4 छेद) बनेगा।',
            ]
          : [
              `बाएँ हिस्से (पंक्ति ${punchR + 1}, स्तंभ ${punchC + 1}) के छेद को देखें।`,
              'बीच की रेखा से खोलने पर दाएँ हिस्से में उसी पंक्ति पर बराबर दूरी पर छेद बनेगा।',
            ]
        : doubleFold
          ? [
              `Start with the punch in the folded top-left quadrant (row ${punchR + 1}, col ${punchC + 1}).`,
              'First unfold across the horizontal fold: mirrors vertically into the bottom-left quadrant.',
              'Second unfold across the vertical fold: mirrors both left holes symmetrically onto the right half (4 total holes).',
            ]
          : [
              `Start with the punch in the folded left half (row ${punchR + 1}, col ${punchC + 1}).`,
              'Unfold across the vertical centerline: creates a horizontal reflection at the same row on the right half.',
            ],
    },
  };
}

export function generateSpatialIqQuestion(level: number, locale: LocaleCode = 'en'): IqQuestion {
  const l = Math.max(1, Math.min(10, Math.round(level)));
  return Math.random() < 0.62
    ? buildBlockRotationQuestion(l, locale)
    : buildPaperFoldQuestion(l, locale);
}
