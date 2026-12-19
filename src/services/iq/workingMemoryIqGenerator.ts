import type { LocaleCode } from '../../types/cognitive';
import type { IqOption, IqQuestion } from '../../types/iq';

function uid(): string {
  return `wm_${Math.random().toString(36).slice(2, 9)}`;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Variant A: Reverse Digit Span (flash sequence -> pick exact reversed string among 6 near-misses) */
function buildReverseDigitSpanQuestion(level: number, locale: LocaleCode = 'en'): IqQuestion {
  const hi = locale === 'hi';
  const span = Math.min(9, 4 + Math.floor((level - 1) * 0.55));
  const revealMs = Math.max(1800, 3400 - level * 150);

  const digits: number[] = [];
  for (let i = 0; i < span; i++) {
    let d = Math.floor(Math.random() * 9) + 1;
    if (i > 0 && d === digits[i - 1]) {
      d = (d % 9) + 1;
    }
    digits.push(d);
  }

  const forwardStr = digits.join(' ');
  const reversedDigits = [...digits].reverse();
  const answer = reversedDigits.join(' ');

  const seen = new Set<string>([answer]);
  const distractors: string[] = [];

  const pushIfUnique = (arr: number[]) => {
    const str = arr.join(' ');
    if (!seen.has(str)) {
      seen.add(str);
      distractors.push(str);
    }
  };

  // Plausible working-memory interference distractors:
  // 1. Forward order lure (didn't reverse)
  pushIfUnique(digits);
  // 2. Transposed adjacent middle digits
  for (let i = 0; i < reversedDigits.length - 1 && distractors.length < 5; i++) {
    const copy = [...reversedDigits];
    [copy[i], copy[i + 1]] = [copy[i + 1]!, copy[i]!];
    pushIfUnique(copy);
  }
  // 3. Single digit substitution
  let guard = 0;
  while (distractors.length < 5 && guard < 40) {
    guard += 1;
    const copy = [...reversedDigits];
    const pos = guard % copy.length;
    copy[pos] = ((copy[pos]! + (guard % 7) + 1) % 9) + 1;
    pushIfUnique(copy);
  }

  const all = shuffle([
    { label: answer, isCorrect: true },
    ...distractors.slice(0, 5).map((label) => ({ label, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

  return {
    id: uid(),
    pillar: 'working-memory',
    level,
    prompt: hi
      ? 'दिखाई गई संख्याओं का ठीक उल्टा (Reverse) क्रम चुनें:'
      : 'Select the EXACT REVERSE order of the flashed digit sequence:',
    subPrompt: hi
      ? 'अंकों को याद रखें और आखिरी से पहले अंक तक उल्टा पढ़ें।'
      : 'Hold the digits in working memory and reverse from last to first.',
    visual: {
      kind: 'memory-flash',
      sequence: forwardStr,
      revealMs,
      instruction: hi
        ? `ध्यान से याद करें (${span} अंक) — फिर उल्टा क्रम चुनें`
        : `Memorize (${span} digits) — then select REVERSE order`,
    },
    options: all.map((o, i): IqOption => ({ id: labels[i]!, label: o.label })),
    correctIndex: all.findIndex((o) => o.isCorrect),
    explanation: {
      ruleFamily: hi ? `उल्टी अंक याददाश्त (${span} अंक)` : `Reverse Digit Span (${span} Digits)`,
      summary: hi
        ? `"${forwardStr}" को आखिरी से पहले तक उल्टा पढ़ने पर "${answer}" बनता है।`
        : `Reversing "${forwardStr}" from last digit to first yields "${answer}".`,
      steps: hi
        ? [
            `दिखाया गया सीधा क्रम: ${forwardStr}।`,
            `दाएँ से बाएँ उल्टा पढ़ें: ${reversedDigits.join(' → ')}।`,
            `बीच के अंकों के उलट-फेर से बचें — सही उत्तर ${answer} है।`,
          ]
        : [
            `Flashed forward sequence: ${forwardStr}.`,
            `Read backwards from the rightmost digit: ${reversedDigits.join(' → ')}.`,
            `Watch out for transposed middle pairs — exact answer is ${answer}.`,
          ],
    },
  };
}

/** Variant B: Rapid Rule-Based Pattern Scanning (timed symbolic transformation) */
function buildPatternScanQuestion(level: number, locale: LocaleCode = 'en'): IqQuestion {
  const hi = locale === 'hi';
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const len = level <= 3 ? 4 : level <= 7 ? 5 : 6;
  const shift = level <= 4 ? 1 : 2;
  const reverseRule = level >= 5;

  const source: string[] = [];
  for (let i = 0; i < len; i++) {
    source.push(letters[Math.floor(Math.random() * 6)]!);
  }

  const transform = (arr: string[], shiftBy: number, doRev: boolean): string => {
    const shifted = arr.map((ch) => {
      const idx = letters.indexOf(ch);
      return letters[(idx + shiftBy) % letters.length]!;
    });
    return (doRev ? [...shifted].reverse() : shifted).join('');
  };

  const answer = transform(source, shift, reverseRule);
  const seen = new Set<string>([answer]);
  const distractors: string[] = [];

  const pushUnique = (s: string) => {
    if (!seen.has(s)) {
      seen.add(s);
      distractors.push(s);
    }
  };

  pushUnique(transform(source, shift, !reverseRule)); // Forgot reverse
  pushUnique(transform(source, shift + 1, reverseRule)); // Off-by-one shift
  pushUnique(transform(source, Math.max(0, shift - 1), reverseRule)); // Unshifted
  // Adjacent swap mutations
  for (let i = 0; i < answer.length - 1 && distractors.length < 5; i++) {
    const chars = answer.split('');
    [chars[i], chars[i + 1]] = [chars[i + 1]!, chars[i]!];
    pushUnique(chars.join(''));
  }
  let guard = 0;
  while (distractors.length < 5 && guard < 40) {
    guard += 1;
    const chars = answer.split('');
    const idx = guard % chars.length;
    chars[idx] = letters[(letters.indexOf(chars[idx]!) + 1 + (guard % 4)) % letters.length]!;
    pushUnique(chars.join(''));
  }

  const all = shuffle([
    { label: answer, isCorrect: true },
    ...distractors.slice(0, 5).map((label) => ({ label, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

  const ruleText = hi
    ? reverseRule
      ? `हर अक्षर को वर्णमाला में +${shift} कदम आगे बढ़ाएं (A→${letters[shift]}), फिर पूरा शब्द उल्टा करें`
      : `हर अक्षर को वर्णमाला में +${shift} कदम आगे बढ़ाएं (A→${letters[shift]})`
    : reverseRule
      ? `Shift each letter +${shift} in the alphabet (A→${letters[shift]}), then REVERSE the string`
      : `Shift each letter forward +${shift} in the alphabet (A→${letters[shift]})`;

  return {
    id: uid(),
    pillar: 'working-memory',
    level,
    prompt: hi
      ? 'ऊपर दिया नियम तेज़ी से लगाएं और सही नया कोड चुनें:'
      : 'Apply the symbolic rule rapidly and select the exact transformed code:',
    visual: {
      kind: 'pattern-scan',
      ruleText,
      sourceTokens: source,
    },
    options: all.map((o, i): IqOption => ({ id: labels[i]!, label: o.label })),
    correctIndex: all.findIndex((o) => o.isCorrect),
    explanation: {
      ruleFamily: hi ? 'तेज़ अक्षर-नियम बदलाव' : 'Rapid Symbolic Transformation',
      summary: hi
        ? `"${source.join('')}" पर +${shift} अक्षर आगे बढ़ाने${reverseRule ? ' और उल्टा करने' : ''} से "${answer}" बनता है।`
        : `Applying +${shift} letter shift${reverseRule ? ' and reversing' : ''} transforms "${source.join('')}" into "${answer}".`,
      steps: hi
        ? [
            `मूल अक्षर: ${source.join(' ')}।`,
            `चरण 1 (+${shift} आगे): ${transform(source, shift, false)}।`,
            reverseRule ? `चरण 2 (उल्टा करें): ${answer}।` : `अंतिम सही कोड: ${answer}।`,
          ]
        : [
            `Source string: ${source.join(' ')}.`,
            `Step 1 (+${shift} shift): ${transform(source, shift, false)}.`,
            reverseRule
              ? `Step 2 (Reverse): ${answer}.`
              : `Final transformed code: ${answer}.`,
          ],
    },
  };
}

export function generateWorkingMemoryIqQuestion(
  level: number,
  locale: LocaleCode = 'en'
): IqQuestion {
  const l = Math.max(1, Math.min(10, Math.round(level)));
  return Math.random() < 0.55
    ? buildReverseDigitSpanQuestion(l, locale)
    : buildPatternScanQuestion(l, locale);
}
