import type { LocaleCode } from '../../types/cognitive';
import type { IqOption, IqQuestion } from '../../types/iq';

function uid(): string {
  return `num_${Math.random().toString(36).slice(2, 9)}`;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function buildNumericOptions(
  answer: number,
  nearOffsets: number[]
): { options: IqOption[]; correctIndex: number } {
  const seen = new Set<number>([answer]);
  const distractors: number[] = [];

  for (const offset of nearOffsets) {
    if (distractors.length >= 5) break;
    const cand = answer + offset;
    if (!seen.has(cand) && Number.isFinite(cand)) {
      seen.add(cand);
      distractors.push(cand);
    }
  }

  let step = 1;
  while (distractors.length < 5) {
    for (const cand of [answer + step, answer - step]) {
      if (distractors.length >= 5) break;
      if (!seen.has(cand)) {
        seen.add(cand);
        distractors.push(cand);
      }
    }
    step += 1;
  }

  const all = shuffle([
    { val: answer, isCorrect: true },
    ...distractors.slice(0, 5).map((val) => ({ val, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  return {
    options: all.map((item, i) => ({ id: labels[i]!, label: String(item.val) })),
    correctIndex: all.findIndex((item) => item.isCorrect),
  };
}

export function generateNumberSeriesQuestion(
  level: number,
  locale: LocaleCode = 'en'
): IqQuestion {
  const hi = locale === 'hi';
  const l = Math.max(1, Math.min(10, Math.round(level)));
  const familyPool =
    l <= 2 ? [0, 1] : l <= 5 ? [1, 2, 3] : l <= 7 ? [2, 3, 4] : [3, 4, 5];
  const family = familyPool[Math.floor(Math.random() * familyPool.length)]!;

  // 0: Linear / Arithmetic Progression
  if (family === 0) {
    const start = 3 + Math.floor(Math.random() * 14);
    const diff = 3 + Math.floor(Math.random() * 9);
    const seq = Array.from({ length: 5 }, (_, i) => start + i * diff);
    const answer = start + 5 * diff;
    const { options, correctIndex } = buildNumericOptions(answer, [
      diff,
      -diff,
      1,
      -1,
      2,
      -2,
      diff + 1,
    ]);
    return {
      id: uid(),
      pillar: 'numerical',
      level: l,
      prompt: hi ? 'इस संख्या क्रम में अगला अंक क्या होगा?' : 'What number comes next in this sequence?',
      visual: { kind: 'sequence', tokens: [...seq.map(String), '?'] },
      options,
      correctIndex,
      explanation: {
        ruleFamily: hi ? 'समान अंतर श्रृंखला (+अंतर)' : 'Arithmetic Progression',
        summary: hi
          ? `हर संख्या में लगातार +${diff} जुड़ रहा है।`
          : `Each term increases by a constant +${diff}.`,
        steps: hi
          ? [
              `अंतर देखें: +${seq[1]! - seq[0]!}, +${seq[2]! - seq[1]!}, +${seq[3]! - seq[2]!}, +${seq[4]! - seq[3]!}।`,
              `हर कदम पर +${diff} जुड़ता है।`,
              `${seq[4]} + ${diff} = ${answer}।`,
            ]
          : [
              `Compute consecutive differences: ${seq[1]! - seq[0]!}, ${seq[2]! - seq[1]!}, ${seq[3]! - seq[2]!}, ${seq[4]! - seq[3]!}.`,
              `Every step adds +${diff}.`,
              `${seq[4]} + ${diff} = ${answer}.`,
            ],
      },
    };
  }

  // 1: Second-Order Differences (Differences-of-Differences)
  if (family === 1) {
    const start = 2 + Math.floor(Math.random() * 8);
    const firstStep = 2 + Math.floor(Math.random() * 4);
    const accel = 2 + Math.floor(Math.random() * 3);
    const seq = [start];
    for (let i = 0; i < 4; i++) {
      seq.push(seq[seq.length - 1]! + firstStep + i * accel);
    }
    const nextDiff = firstStep + 4 * accel;
    const answer = seq[seq.length - 1]! + nextDiff;
    const { options, correctIndex } = buildNumericOptions(answer, [
      accel,
      -accel,
      -1,
      2,
      accel * 2,
      -2,
    ]);
    return {
      id: uid(),
      pillar: 'numerical',
      level: l,
      prompt: hi
        ? 'इस तेज़ी से बढ़ती श्रृंखला में अगली संख्या खोजें:'
        : 'Find the next number in this accelerating sequence:',
      visual: { kind: 'sequence', tokens: [...seq.map(String), '?'] },
      options,
      correctIndex,
      explanation: {
        ruleFamily: hi ? 'बढ़ता हुआ अंतर' : 'Second-Order Difference',
        summary: hi
          ? `हर बार दो संख्याओं के बीच का अंतर +${accel} बढ़ता जा रहा है।`
          : `The gap between terms grows by +${accel} each step.`,
        steps: hi
          ? [
              `पहले अंतर: +${firstStep}, +${firstStep + accel}, +${firstStep + 2 * accel}, +${firstStep + 3 * accel}।`,
              `हर बार अंतर +${accel} बढ़ता है, इसलिए अगला अंतर +${nextDiff} होगा।`,
              `${seq[4]} + ${nextDiff} = ${answer}।`,
            ]
          : [
              `First differences: +${firstStep}, +${firstStep + accel}, +${firstStep + 2 * accel}, +${firstStep + 3 * accel}.`,
              `The difference increases by +${accel} each time, so the next gap is +${nextDiff}.`,
              `${seq[4]} + ${nextDiff} = ${answer}.`,
            ],
      },
    };
  }

  // 2: Alternating Double Interleaved Sequence
  if (family === 2) {
    const a0 = 4 + Math.floor(Math.random() * 10);
    const dA = 3 + Math.floor(Math.random() * 5);
    const b0 = 40 + Math.floor(Math.random() * 15);
    const dB = -(2 + Math.floor(Math.random() * 4));
    const seq = [a0, b0, a0 + dA, b0 + dB, a0 + 2 * dA, b0 + 2 * dB];
    const answer = a0 + 3 * dA;
    const { options, correctIndex } = buildNumericOptions(answer, [
      dA,
      -dA,
      dB,
      2,
      -2,
      1,
    ]);
    return {
      id: uid(),
      pillar: 'numerical',
      level: l,
      prompt: hi
        ? 'इस दोहरी श्रृंखला में अगली संख्या क्या होगी?'
        : 'Identify the next value in this interleaved sequence:',
      visual: { kind: 'sequence', tokens: [...seq.map(String), '?'], highlightIndices: [0, 2, 4] },
      options,
      correctIndex,
      explanation: {
        ruleFamily: hi ? 'दोहरी श्रृंखला (Alternating)' : 'Alternating Double Sequence',
        summary: hi
          ? `1ला, 3रा, 5वां स्थान एक श्रृंखला (+${dA}) है और 2रा, 4था, 6ठा दूसरी श्रृंखला (${dB}) है।`
          : `Odd positions form one series (+${dA}), while even positions form a separate series (${dB}).`,
        steps: hi
          ? [
              `विषम स्थान (1, 3, 5): ${a0} → ${a0 + dA} → ${a0 + 2 * dA} (+${dA} हर कदम)।`,
              `सम स्थान (2, 4, 6): ${b0} → ${b0 + dB} → ${b0 + 2 * dB} (${dB})।`,
              `7वां स्थान पहली श्रृंखला का है: ${a0 + 2 * dA} + ${dA} = ${answer}।`,
            ]
          : [
              `Odd positions (1st, 3rd, 5th): ${a0} → ${a0 + dA} → ${a0 + 2 * dA} (adds +${dA} each step).`,
              `Even positions (2nd, 4th, 6th): ${b0} → ${b0 + dB} → ${b0 + 2 * dB} (changes by ${dB}).`,
              `The 7th position belongs to the odd series: ${a0 + 2 * dA} + ${dA} = ${answer}.`,
            ],
      },
    };
  }

  // 3: Multiplicative Ratio + Constant Offset (×k + c)
  if (family === 3) {
    const start = 2 + Math.floor(Math.random() * 4);
    const mult = 2;
    const offset = 1 + Math.floor(Math.random() * 4);
    const seq = [start];
    for (let i = 0; i < 4; i++) {
      seq.push(seq[seq.length - 1]! * mult + offset);
    }
    const answer = seq[4]! * mult + offset;
    const { options, correctIndex } = buildNumericOptions(answer, [
      -offset,
      offset,
      2,
      -2,
      4,
      -4,
    ]);
    return {
      id: uid(),
      pillar: 'numerical',
      level: l,
      prompt: hi
        ? 'इस गुणा-और-जोड़ श्रृंखला में अगली संख्या क्या होगी?'
        : 'What number completes this ratio-and-shift sequence?',
      visual: { kind: 'sequence', tokens: [...seq.map(String), '?'] },
      options,
      correctIndex,
      explanation: {
        ruleFamily: hi ? 'गुणा + जोड़ सूत्र (×2 + c)' : 'Ratio + Shift Formula',
        summary: hi
          ? `हर संख्या को 2 से गुणा करके +${offset} जोड़ा जा रहा है।`
          : `Each term doubles and adds +${offset}: next = (previous × 2) + ${offset}.`,
        steps: hi
          ? [
              `जांचें: ${seq[0]}×2 + ${offset} = ${seq[1]}; ${seq[1]}×2 + ${offset} = ${seq[2]}।`,
              `आखिरी पद जांचें: ${seq[3]}×2 + ${offset} = ${seq[4]}।`,
              `अगली संख्या: ${seq[4]}×2 + ${offset} = ${answer}।`,
            ]
          : [
              `Verify on first steps: ${seq[0]}×2 + ${offset} = ${seq[1]}; ${seq[1]}×2 + ${offset} = ${seq[2]}.`,
              `Verify last known step: ${seq[3]}×2 + ${offset} = ${seq[4]}.`,
              `Apply formula: ${seq[4]}×2 + ${offset} = ${answer}.`,
            ],
      },
    };
  }

  // 4: Fibonacci-Style Sum of Prior Two Terms + Offset
  if (family === 4) {
    const a = 2 + Math.floor(Math.random() * 5);
    const b = 3 + Math.floor(Math.random() * 6);
    const seq = [a, b];
    for (let i = 0; i < 4; i++) {
      seq.push(seq[seq.length - 1]! + seq[seq.length - 2]!);
    }
    const answer = seq[seq.length - 1]! + seq[seq.length - 2]!;
    const { options, correctIndex } = buildNumericOptions(answer, [
      2,
      -2,
      4,
      -3,
      seq[4]! - seq[3]!,
      1,
    ]);
    return {
      id: uid(),
      pillar: 'numerical',
      level: l,
      prompt: hi
        ? 'पिछली संख्याओं के जोड़ वाली इस श्रृंखला में अगला अंक बताएं:'
        : 'Determine the missing number in this recursive sequence:',
      visual: { kind: 'sequence', tokens: [...seq.map(String), '?'] },
      options,
      correctIndex,
      explanation: {
        ruleFamily: hi ? 'पिछली दो संख्याओं का जोड़ (Fibonacci)' : 'Recursive Sum (Fibonacci Pattern)',
        summary: hi
          ? 'हर नई संख्या अपने ठीक पहले की दो संख्याओं का जोड़ है।'
          : 'Every term starting at position 3 equals the sum of the two immediately preceding terms.',
        steps: hi
          ? [
              `${seq[0]} + ${seq[1]} = ${seq[2]}; ${seq[1]} + ${seq[2]} = ${seq[3]}।`,
              `${seq[3]} + ${seq[4]} = ${seq[5]}।`,
              `अगली संख्या: ${seq[4]} + ${seq[5]} = ${answer}।`,
            ]
          : [
              `${seq[0]} + ${seq[1]} = ${seq[2]}; ${seq[1]} + ${seq[2]} = ${seq[3]}.`,
              `${seq[3]} + ${seq[4]} = ${seq[5]}.`,
              `Next term: ${seq[4]} + ${seq[5]} = ${answer}.`,
            ],
      },
    };
  }

  // 5: Quantitative Ratio & Proportional Logic (Levels 8–10)
  const unitA = 3 + Math.floor(Math.random() * 5);
  const unitB = 2 + Math.floor(Math.random() * 4);
  const mult = 3 + Math.floor(Math.random() * 5);
  const total = (unitA + unitB) * mult;
  const answer = unitA * mult;
  const { options, correctIndex } = buildNumericOptions(answer, [
    unitB * mult - answer,
    mult,
    -mult,
    unitA,
    -unitB,
    2,
  ]);
  return {
    id: uid(),
    pillar: 'numerical',
    level: l,
    prompt: hi
      ? `कुल ${total} छात्रों को समूह X और समूह Y में ${unitA}:${unitB} के अनुपात में बाँटा गया है। समूह X में कितने छात्र हैं?`
      : `A research cohort of ${total} participants is split in a ${unitA}:${unitB} ratio between Group X and Group Y. How many participants are in Group X?`,
    visual: {
      kind: 'sequence',
      tokens: hi
        ? [`कुल = ${total}`, `अनुपात ${unitA} : ${unitB}`, 'समूह X = ?']
        : [`Total = ${total}`, `Ratio ${unitA} : ${unitB}`, 'Group X = ?'],
    },
    options,
    correctIndex,
    explanation: {
      ruleFamily: hi ? 'अनुपात तर्क (Ratio Logic)' : 'Quantitative Proportional Logic',
      summary: hi
        ? `कुल (${total}) को कुल भागों (${unitA + unitB}) से भाग देकर 1 भाग (${mult}) निकालें, फिर ${unitA} से गुणा करें।`
        : `Divide total (${total}) by total parts (${unitA + unitB}) to find 1 part (${mult}), then multiply by ${unitA}.`,
      steps: hi
        ? [
            `कुल अनुपात भाग = ${unitA} + ${unitB} = ${unitA + unitB}।`,
            `1 भाग का मान = ${total} ÷ ${unitA + unitB} = ${mult}।`,
            `समूह X = ${unitA} × ${mult} = ${answer}।`,
          ]
        : [
            `Total ratio parts = ${unitA} + ${unitB} = ${unitA + unitB}.`,
            `Value of 1 part = ${total} ÷ ${unitA + unitB} = ${mult}.`,
            `Group X = ${unitA} × ${mult} = ${answer}.`,
          ],
    },
  };
}
