import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Film } from 'lucide-react';
import type { GameId } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

interface GameIntroDemoProps {
  gameId: GameId;
  videoUrl?: string;
  reducedMotion?: boolean;
}

const DEMO_DURATION_MS = 6000;

function lerp(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return a + (b - a) * clamped;
}

function easeInOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/** Smooth animated tap pointer for SVG demos */
const DemoPointer: React.FC<{ x: number; y: number; tapping?: boolean; frozen?: boolean }> = ({
  x,
  y,
  tapping = false,
  frozen = false,
}) => (
  <g transform={`translate(${x}, ${y})`}>
    {tapping && (
      <circle
        cx="0"
        cy="0"
        r="14"
        fill="none"
        stroke="#0D9488"
        strokeWidth="2.5"
        strokeOpacity="0.7"
      />
    )}
    <circle
      cx="0"
      cy="0"
      r={tapping ? 7 : 8}
      fill={frozen ? '#E11D48' : '#0F172A'}
      fillOpacity={frozen ? 0.18 : 0.14}
    />
    <path
      d="M-1,-1 L-1,16 L4,11.5 L8,18 L11,16.5 L7,10 L13,10 Z"
      fill={frozen ? '#DC2626' : '#0F172A'}
      stroke="#FFFFFF"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </g>
);

function getCaptionForProgress(gameId: GameId, p: number): string {
  switch (gameId) {
    case 'sequence-grid':
      if (p < 0.44) return '1. Watch the tiles light up in sequence';
      if (p < 0.88) return '2. Tap each tile in the exact same order';
      return 'Sequence complete — grid & span adapt to your level';
    case 'n-back':
      if (p < 0.4) return '1. Track the continuous stream of shape cards';
      if (p < 0.82) return '2. Current card matches 2 steps back — tap MATCH';
      return 'Match confirmed — speed & accuracy both score';
    case 'stroop':
      if (p < 0.34) return '1. Notice the word says RED, but the ink is TEAL';
      if (p < 0.78) return '2. Ignore the text — tap the matching INK COLOR';
      return 'Correct — always respond to ink color';
    case 'flanker':
      if (p < 0.38) return '1. Focus ONLY on the center arrow (<)';
      if (p < 0.8) return '2. Ignore flanking arrows — tap Left';
      return 'Clean focus under visual conflict';
    case 'go-no-go':
      if (p < 0.46) return '1. Green GO circle — tap immediately for fast ms RT';
      if (p < 0.88) return '2. Red HOLD triangle — freeze and do NOT tap';
      return 'Great impulse control with zero false alarms';
    case 'symbol-pair':
      if (p < 0.42) return '1. Find the center symbol in the top key bar';
      if (p < 0.82) return '2. Tap or press the paired digit (2) rapidly';
      return 'Match as many pairs as possible in 60 seconds';
    case 'trail-making':
      if (p < 0.84) return 'Alternate numbers and letters: 1 → A → 2 → B';
      return 'Clean alternating set shift!';
    case 'rule-switcher':
      if (p < 0.48) return '1. Banner says COLOR — sort Indigo Circle to Indigo bin';
      return '2. Rule flips to SHAPE — switch and sort to Circle bin!';
    case 'mental-rotation':
      if (p < 0.5) return '1. Mentally rotate the reference block (no mirror flips)';
      return '2. Select the exact rotated match (Option B)';
    case 'pathfinder-maze':
      if (p < 0.34) return '1. Memorize the glowing route from S to F';
      if (p < 0.52) return '2. Fog hides the path — recall from memory';
      return '3. Trace adjacent tiles step-by-step from S to F';
  }
}

const AnimatedSvgWalkthrough: React.FC<{ gameId: GameId; progress: number }> = ({
  gameId,
  progress: p,
}) => {
  const { isHindi } = useLanguage();
  switch (gameId) {
    /* 1. SEQUENCE GRID */
    case 'sequence-grid': {
      // 3x3 tiles centered in 320x180 viewBox
      const seq = [1, 5, 6]; // indices in 3x3
      const tileCoords = (idx: number) => {
        const r = Math.floor(idx / 3);
        const c = idx % 3;
        return { x: 106 + c * 38, y: 34 + r * 38 };
      };

      const activeWatchIdx =
        p < 0.14 ? 0 : p < 0.28 ? 1 : p < 0.42 ? 2 : -1;
      const doneSteps = p < 0.52 ? 0 : p < 0.66 ? 1 : p < 0.8 ? 2 : 3;

      let ptrX = 240;
      let ptrY = 125;
      let tapping = false;
      if (p >= 0.44 && p < 0.9) {
        const c0 = tileCoords(seq[0]!);
        const c1 = tileCoords(seq[1]!);
        const c2 = tileCoords(seq[2]!);
        if (p < 0.56) {
          const t = easeInOut((p - 0.44) / 0.08);
          ptrX = lerp(235, c0.x + 16, t);
          ptrY = lerp(120, c0.y + 16, t);
          tapping = p >= 0.51 && p < 0.56;
        } else if (p < 0.7) {
          const t = easeInOut((p - 0.56) / 0.09);
          ptrX = lerp(c0.x + 16, c1.x + 16, t);
          ptrY = lerp(c0.y + 16, c1.y + 16, t);
          tapping = p >= 0.65 && p < 0.7;
        } else {
          const t = easeInOut((p - 0.7) / 0.09);
          ptrX = lerp(c1.x + 16, c2.x + 16, t);
          ptrY = lerp(c1.y + 16, c2.y + 16, t);
          tapping = p >= 0.79 && p < 0.85;
        }
      }

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            {p < 0.44 ? 'WATCH SEQUENCE' : 'YOUR TURN — REPEAT ORDER'}
          </text>
          {Array.from({ length: 9 }, (_, idx) => {
            const { x, y } = tileCoords(idx);
            const watchMatch = activeWatchIdx >= 0 && seq[activeWatchIdx] === idx;
            const seqPos = seq.indexOf(idx);
            const isChecked = p >= 0.44 && seqPos >= 0 && seqPos < doneSteps;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width="32"
                  height="32"
                  rx="7"
                  fill={watchMatch ? '#0D9488' : isChecked ? '#14B8A6' : '#FFFFFF'}
                  stroke={watchMatch || isChecked ? '#0F766E' : '#CBD5E1'}
                  strokeWidth="2"
                />
                {watchMatch && (
                  <text x={x + 16} y={y + 20} textAnchor="middle" fontSize="12" fontWeight="800" fill="#FFFFFF">
                    {activeWatchIdx + 1}
                  </text>
                )}
                {isChecked && (
                  <text x={x + 16} y={y + 20} textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF">
                    ✓
                  </text>
                )}
              </g>
            );
          })}
          {p >= 0.44 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 2. N-BACK MATCH */
    case 'n-back': {
      const slide = easeInOut(Math.min(1, p / 0.35));
      const highlightMatch = p >= 0.42;
      const tapping = p >= 0.66 && p < 0.78;
      const ptrX = lerp(245, 112, easeInOut((p - 0.45) / 0.2));
      const ptrY = lerp(160, 145, easeInOut((p - 0.45) / 0.2));

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#4F46E5">
            ACTIVE RULE: 2-BACK MATCH
          </text>

          {/* Card N-2 */}
          <g transform={`translate(${lerp(34, 48, slide)}, 44)`}>
            <rect
              width="58"
              height="62"
              rx="10"
              fill="#FFFFFF"
              stroke={highlightMatch ? '#0D9488' : '#CBD5E1'}
              strokeWidth={highlightMatch ? 2.5 : 1.5}
            />
            <circle cx="29" cy="27" r="14" fill="#0D9488" />
            <text x="29" y="54" textAnchor="middle" fontSize="8" fontWeight="700" fill="#64748B">
              2 AGO
            </text>
          </g>

          {/* Card N-1 */}
          <g transform="translate(131, 44)">
            <rect width="58" height="62" rx="10" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <polygon points="29,14 43,40 15,40" fill="#D97706" />
            <text x="29" y="54" textAnchor="middle" fontSize="8" fontWeight="700" fill="#94A3B8">
              1 AGO
            </text>
          </g>

          {/* Card NOW */}
          <g transform={`translate(${lerp(248, 214, slide)}, 44)`}>
            <rect
              width="58"
              height="62"
              rx="10"
              fill={highlightMatch ? '#F0FDFA' : '#FFFFFF'}
              stroke={highlightMatch ? '#0D9488' : '#4F46E5'}
              strokeWidth="2.5"
            />
            <circle cx="29" cy="27" r="14" fill="#0D9488" />
            <text x="29" y="54" textAnchor="middle" fontSize="8" fontWeight="800" fill="#0F766E">
              NOW
            </text>
          </g>

          {/* Connecting Match Arc */}
          {highlightMatch && (
            <path
              d="M77,42 Q160,18 243,42"
              fill="none"
              stroke="#0D9488"
              strokeWidth="2.2"
              strokeDasharray="4 3"
            />
          )}

          {/* Action Buttons */}
          <rect
            x="64"
            y="128"
            width="96"
            height="32"
            rx="8"
            fill={tapping || p >= 0.78 ? '#0D9488' : '#FFFFFF'}
            stroke="#0D9488"
            strokeWidth="2"
          />
          <text
            x="112"
            y="148"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={tapping || p >= 0.78 ? '#FFFFFF' : '#0F766E'}
          >
            {p >= 0.78 ? '✓ MATCH!' : 'MATCH'}
          </text>

          <rect x="172" y="128" width="88" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="216" y="148" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
            NO MATCH
          </text>

          {p >= 0.45 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 3. STROOP COLOR CHALLENGE */
    case 'stroop': {
      const moveT = easeInOut((p - 0.35) / 0.25);
      const ptrX = lerp(220, 94, moveT);
      const ptrY = lerp(148, 134, moveT);
      const tapping = p >= 0.62 && p < 0.76;
      const confirmed = p >= 0.76;

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            {isHindi ? 'शब्द नहीं — स्याही का रंग चुनें' : 'TAP INK COLOR — IGNORE WORD TEXT'}
          </text>

          {/* Stimulus Card */}
          <rect x="70" y="30" width="180" height="64" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.8" />
          <text x="160" y="72" textAnchor="middle" fontSize="30" fontWeight="900" fill="#0D9488">
            {isHindi ? 'लाल' : 'RED'}
          </text>
          <text x="160" y="88" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0F766E">
            {isHindi ? 'स्याही = हरा' : 'Ink = TEAL'}
          </text>

          {/* Option Buttons */}
          <rect
            x="48"
            y="114"
            width="96"
            height="38"
            rx="10"
            fill={confirmed || tapping ? '#0D9488' : '#FFFFFF'}
            stroke="#0D9488"
            strokeWidth="2.2"
          />
          <text
            x="96"
            y="137"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={confirmed || tapping ? '#FFFFFF' : '#0F766E'}
          >
            {confirmed ? '✓ TEAL' : '● TEAL [1]'}
          </text>

          <rect x="176" y="114" width="96" height="38" rx="10" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
          <text x="224" y="137" textAnchor="middle" fontSize="11" fontWeight="700" fill="#DC2626">
            ▲ RED [3]
          </text>

          {p >= 0.32 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 4. FLANKER ARROW DASH */
    case 'flanker': {
      const pulse = p >= 0.2 && p < 0.7 ? 1 + Math.sin(p * Math.PI * 12) * 0.06 : 1;
      const moveT = easeInOut((p - 0.42) / 0.22);
      const ptrX = lerp(225, 102, moveT);
      const ptrY = lerp(146, 138, moveT);
      const tapping = p >= 0.66 && p < 0.78;
      const confirmed = p >= 0.78;
      const arrows = ['>', '>', '<', '>', '>'];

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            MATCH ONLY THE CENTER ARROW
          </text>

          <rect x="34" y="34" width="252" height="62" rx="14" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
          {arrows.map((sym, i) => {
            const isCenter = i === 2;
            const cx = 64 + i * 48;
            return (
              <g
                key={i}
                transform={isCenter ? `translate(${cx}, 65) scale(${pulse}) translate(${-cx}, -65)` : undefined}
              >
                <rect
                  x={cx - 18}
                  y="45"
                  width="36"
                  height="40"
                  rx="8"
                  fill={isCenter ? '#F0FDFA' : '#F8FAFC'}
                  stroke={isCenter ? '#0D9488' : '#E2E8F0'}
                  strokeWidth={isCenter ? 2.5 : 1}
                />
                <text
                  x={cx}
                  y="73"
                  textAnchor="middle"
                  fontSize="24"
                  fontWeight="900"
                  fill={isCenter ? '#0F766E' : '#94A3B8'}
                >
                  {sym}
                </text>
              </g>
            );
          })}

          <rect
            x="54"
            y="118"
            width="96"
            height="36"
            rx="10"
            fill={confirmed || tapping ? '#0D9488' : '#FFFFFF'}
            stroke="#0D9488"
            strokeWidth="2"
          />
          <text
            x="102"
            y="140"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={confirmed || tapping ? '#FFFFFF' : '#0F766E'}
          >
            {confirmed ? '✓ LEFT' : '← LEFT'}
          </text>

          <rect x="170" y="118" width="96" height="36" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="218" y="140" textAnchor="middle" fontSize="11" fontWeight="700" fill="#64748B">
            RIGHT →
          </text>

          {p >= 0.4 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 5. GO / NO-GO REACTION */
    case 'go-no-go': {
      const isGoPhase = p < 0.48;
      const goTap = isGoPhase && p >= 0.22 && p < 0.34;
      const goDone = isGoPhase && p >= 0.34;
      const ptrX = isGoPhase ? lerp(230, 160, easeInOut((p - 0.08) / 0.14)) : 244;
      const ptrY = isGoPhase ? lerp(130, 92, easeInOut((p - 0.08) / 0.14)) : 126;

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            {isGoPhase ? 'GREEN CIRCLE = TAP FAST' : 'RED TRIANGLE = WITHHOLD (DO NOT TAP)'}
          </text>

          <rect
            x="66"
            y="32"
            width="188"
            height="118"
            rx="16"
            fill={isGoPhase ? '#F0FDFA' : '#FEF2F2'}
            stroke={isGoPhase ? '#0D9488' : '#DC2626'}
            strokeWidth="2.4"
          />

          {isGoPhase ? (
            <g>
              <circle cx="160" cy="82" r="28" fill="#0D9488" />
              <text x="160" y="88" textAnchor="middle" fontSize="15" fontWeight="900" fill="#FFFFFF">
                GO!
              </text>
              {goDone && (
                <text x="160" y="132" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0F766E">
                  ✓ 274 ms
                </text>
              )}
            </g>
          ) : (
            <g>
              <polygon points="160,50 192,108 128,108" fill="#DC2626" />
              <text x="160" y="96" textAnchor="middle" fontSize="11" fontWeight="900" fill="#FFFFFF">
                HOLD
              </text>
              <text x="160" y="132" textAnchor="middle" fontSize="11" fontWeight="800" fill="#991B1B">
                ✓ Clean Hold — No Tap
              </text>
            </g>
          )}

          <DemoPointer x={ptrX} y={ptrY} tapping={goTap} frozen={!isGoPhase} />
        </svg>
      );
    }

    /* 6. SYMBOL PAIR MATCH */
    case 'symbol-pair': {
      const highlightKey = p >= 0.2;
      const moveT = easeInOut((p - 0.42) / 0.22);
      const ptrX = lerp(240, 134, moveT);
      const ptrY = lerp(158, 146, moveT);
      const tapping = p >= 0.65 && p < 0.78;
      const confirmed = p >= 0.78;
      const symbols = ['◇', '⬡', '△', '✦'];

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />

          {/* Top Key Bar */}
          {symbols.map((sym, i) => {
            const bx = 56 + i * 54;
            const isMatch = i === 1 && highlightKey;
            return (
              <g key={sym}>
                <rect
                  x={bx}
                  y="14"
                  width="46"
                  height="42"
                  rx="9"
                  fill={isMatch ? '#CCFBF1' : '#FFFFFF'}
                  stroke={isMatch ? '#0D9488' : '#CBD5E1'}
                  strokeWidth={isMatch ? 2.4 : 1.4}
                />
                <text x={bx + 23} y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#0F766E">
                  {sym}
                </text>
                <text x={bx + 23} y="50" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0F172A">
                  {i + 1}
                </text>
              </g>
            );
          })}

          {/* Lookup Line */}
          {highlightKey && (
            <line
              x1="133"
              y1="57"
              x2="160"
              y2="72"
              stroke="#0D9488"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
          )}

          {/* Target Symbol */}
          <rect
            x="128"
            y="72"
            width="64"
            height="46"
            rx="12"
            fill={confirmed ? '#F0FDFA' : '#EEF2FF'}
            stroke={confirmed ? '#0D9488' : '#4F46E5'}
            strokeWidth="2.2"
          />
          <text x="160" y="103" textAnchor="middle" fontSize="26" fontWeight="800" fill="#4338CA">
            ⬡
          </text>

          {/* Bottom Digit Pad */}
          {[1, 2, 3, 4].map((d, i) => {
            const dx = 62 + i * 50;
            const active = d === 2 && (tapping || confirmed);
            return (
              <g key={d}>
                <rect
                  x={dx}
                  y="130"
                  width="42"
                  height="32"
                  rx="8"
                  fill={active ? '#0D9488' : '#FFFFFF'}
                  stroke={active ? '#0F766E' : '#CBD5E1'}
                  strokeWidth="1.8"
                />
                <text
                  x={dx + 21}
                  y="150"
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="800"
                  fill={active ? '#FFFFFF' : '#0F172A'}
                >
                  {d === 2 && confirmed ? '✓' : d}
                </text>
              </g>
            );
          })}

          {p >= 0.4 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 7. TRAIL MAKING LITE */
    case 'trail-making': {
      const nodes = [
        { label: '1', x: 74, y: 122 },
        { label: 'A', x: 132, y: 54 },
        { label: '2', x: 204, y: 126 },
        { label: 'B', x: 248, y: 56 },
      ];
      const safeP = Math.max(0, Math.min(0.9999, p));
      const progressStep = safeP * 4.5;
      const connectedCount = Math.max(1, Math.min(4, Math.floor(progressStep) + 1));
      const segIdx = Math.max(0, Math.min(2, Math.floor(progressStep)));
      const segFrac = Math.max(0, Math.min(1, progressStep - segIdx));
      const from = nodes[segIdx]!;
      const to = nodes[Math.min(3, segIdx + 1)]!;
      const ptrX = safeP < 0.85 ? lerp(from.x, to.x, easeInOut(segFrac)) : nodes[3]!.x;
      const ptrY = safeP < 0.85 ? lerp(from.y, to.y, easeInOut(segFrac)) : nodes[3]!.y;

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#B45309">
            ALTERNATE ORDER: 1 → A → 2 → B
          </text>

          {/* Animated Trail Lines */}
          {nodes.slice(0, Math.max(0, connectedCount - 1)).map((n, i) => {
            const nxt = nodes[i + 1]!;
            return (
              <line
                key={n.label}
                x1={n.x}
                y1={n.y}
                x2={nxt.x}
                y2={nxt.y}
                stroke="#0D9488"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            );
          })}

          {nodes.map((n, i) => {
            const done = i < connectedCount;
            const isLetter = n.label === 'A' || n.label === 'B';
            return (
              <g key={n.label}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r="19"
                  fill={done ? '#0D9488' : isLetter ? '#EEF2FF' : '#FFFFFF'}
                  stroke={done ? '#0F766E' : isLetter ? '#6366F1' : '#94A3B8'}
                  strokeWidth="2.4"
                />
                <text
                  x={n.x}
                  y={n.y + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="800"
                  fill={done ? '#FFFFFF' : isLetter ? '#4338CA' : '#0F172A'}
                >
                  {n.label}
                </text>
              </g>
            );
          })}

          <DemoPointer x={ptrX} y={ptrY} tapping={segFrac < 0.18 || segFrac > 0.85} />
        </svg>
      );
    }

    /* 8. RULE SWITCHER */
    case 'rule-switcher': {
      const isColorRule = p < 0.5;
      const localP = isColorRule ? p / 0.5 : (p - 0.5) / 0.5;
      const moveT = easeInOut((localP - 0.25) / 0.35);
      // Center stimulus = Indigo Circle. Left bin = Teal Circle. Right bin = Indigo Square.
      const targetX = isColorRule ? 220 : 100;
      const ptrX = lerp(160, targetX, moveT);
      const ptrY = lerp(100, 144, moveT);
      const tapping = localP >= 0.62 && localP < 0.82;

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />

          {/* Active Rule Banner */}
          <rect
            x="68"
            y="10"
            width="184"
            height="28"
            rx="9"
            fill={isColorRule ? '#CCFBF1' : '#E0E7FF'}
            stroke={isColorRule ? '#0D9488' : '#4F46E5'}
            strokeWidth="2"
          />
          <text
            x="160"
            y="28"
            textAnchor="middle"
            fontSize="11"
            fontWeight="900"
            fill={isColorRule ? '#115E59' : '#3730A3'}
          >
            {isColorRule ? 'RULE: MATCH BY COLOR' : 'RULE SWITCHED: MATCH BY SHAPE'}
          </text>

          {/* Stimulus Card (Indigo Circle) */}
          <rect x="130" y="48" width="60" height="54" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.8" />
          <circle cx="160" cy="75" r="16" fill="#4F46E5" />

          {/* Left Bin: Teal Circle */}
          <rect
            x="48"
            y="116"
            width="104"
            height="48"
            rx="10"
            fill={!isColorRule && localP >= 0.62 ? '#EEF2FF' : '#FFFFFF'}
            stroke={!isColorRule && localP >= 0.62 ? '#4F46E5' : '#CBD5E1'}
            strokeWidth="2"
          />
          <circle cx="76" cy="140" r="11" fill="#0D9488" />
          <text x="118" y="137" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0F172A">
            Teal
          </text>
          <text x="118" y="149" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
            Circle
          </text>

          {/* Right Bin: Indigo Square */}
          <rect
            x="168"
            y="116"
            width="104"
            height="48"
            rx="10"
            fill={isColorRule && localP >= 0.62 ? '#F0FDFA' : '#FFFFFF'}
            stroke={isColorRule && localP >= 0.62 ? '#0D9488' : '#CBD5E1'}
            strokeWidth="2"
          />
          <rect x="184" y="129" width="22" height="22" rx="4" fill="#4F46E5" />
          <text x="236" y="137" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0F172A">
            Indigo
          </text>
          <text x="236" y="149" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
            Square
          </text>

          <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />
        </svg>
      );
    }

    /* 9. MENTAL ROTATION */
    case 'mental-rotation': {
      const rotT = easeInOut(Math.min(1, p / 0.45));
      const angle = rotT * 90;
      const moveX = lerp(74, 240, easeInOut((p - 0.3) / 0.25));
      const tapping = p >= 0.68 && p < 0.82;
      const confirmed = p >= 0.78;
      const ptrX = lerp(170, 244, easeInOut((p - 0.52) / 0.16));
      const ptrY = lerp(146, 118, easeInOut((p - 0.52) / 0.16));

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#6D28D9">
            ROTATE MENTALLY — PICK TRUE 90° MATCH
          </text>

          {/* Reference Box */}
          <rect x="28" y="42" width="90" height="90" rx="14" fill="#F5F3FF" stroke="#A78BFA" strokeWidth="2" />
          <g transform="translate(73, 87)">
            <rect x="-18" y="-24" width="14" height="14" rx="3" fill="#7C3AED" />
            <rect x="-18" y="-8" width="14" height="14" rx="3" fill="#7C3AED" />
            <rect x="-18" y="8" width="14" height="14" rx="3" fill="#7C3AED" />
            <rect x="-2" y="8" width="14" height="14" rx="3" fill="#7C3AED" />
          </g>
          <text x="73" y="148" textAnchor="middle" fontSize="9" fontWeight="700" fill="#6D28D9">
            REFERENCE
          </text>

          {/* Option A (Mirrored Distractor) */}
          <rect x="136" y="48" width="70" height="78" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
          <g transform="translate(171, 86)">
            <rect x="4" y="-20" width="12" height="12" rx="2.5" fill="#94A3B8" />
            <rect x="4" y="-6" width="12" height="12" rx="2.5" fill="#94A3B8" />
            <rect x="4" y="8" width="12" height="12" rx="2.5" fill="#94A3B8" />
            <rect x="-10" y="8" width="12" height="12" rx="2.5" fill="#94A3B8" />
          </g>
          <text x="171" y="142" textAnchor="middle" fontSize="9" fontWeight="700" fill="#94A3B8">
            A (Mirrored)
          </text>

          {/* Option B (True 90 deg rotation) */}
          <rect
            x="216"
            y="48"
            width="76"
            height="78"
            rx="12"
            fill={confirmed ? '#F0FDFA' : '#FFFFFF'}
            stroke={confirmed ? '#0D9488' : '#CBD5E1'}
            strokeWidth={confirmed ? 2.5 : 1.5}
          />
          <g transform="translate(254, 86) rotate(90)">
            <rect x="-16" y="-20" width="12" height="12" rx="2.5" fill="#0D9488" />
            <rect x="-16" y="-6" width="12" height="12" rx="2.5" fill="#0D9488" />
            <rect x="-16" y="8" width="12" height="12" rx="2.5" fill="#0D9488" />
            <rect x="-2" y="8" width="12" height="12" rx="2.5" fill="#0D9488" />
          </g>
          <text x="254" y="142" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0F766E">
            {confirmed ? '✓ B (90° Match)' : 'Option B'}
          </text>

          {/* Ghost rotating overlay */}
          {p < 0.6 && (
            <g transform={`translate(${moveX}, 86) rotate(${angle})`} opacity="0.45">
              <rect x="-16" y="-20" width="12" height="12" rx="2.5" fill="#7C3AED" />
              <rect x="-16" y="-6" width="12" height="12" rx="2.5" fill="#7C3AED" />
              <rect x="-16" y="8" width="12" height="12" rx="2.5" fill="#7C3AED" />
              <rect x="-2" y="8" width="12" height="12" rx="2.5" fill="#7C3AED" />
            </g>
          )}

          {p >= 0.5 && <DemoPointer x={ptrX} y={ptrY} tapping={tapping} />}
        </svg>
      );
    }

    /* 10. PATHFINDER MAZE */
    case 'pathfinder-maze': {
      // 4x4 grid, path = [0, 1, 5, 6, 10, 11]
      const route = [0, 1, 5, 6, 10, 11];
      const cellXY = (idx: number) => {
        const r = Math.floor(idx / 4);
        const c = idx % 4;
        return { x: 100 + c * 31, y: 32 + r * 31 };
      };
      const isReveal = p < 0.34;
      const isTrace = p >= 0.5;
      const traceCount = isTrace
        ? Math.min(route.length, 1 + Math.floor(((p - 0.5) / 0.42) * (route.length - 1)))
        : 1;
      const headCell = route[Math.min(route.length - 1, traceCount - 1)]!;
      const headXY = cellXY(headCell);

      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#F8FAFC" />
          <text x="160" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            {isReveal
              ? 'MEMORIZE GLOWING PATH'
              : !isTrace
                ? 'FOG HIDES THE ROUTE'
                : 'TRACE FROM S TO F'}
          </text>

          {Array.from({ length: 16 }, (_, idx) => {
            const { x, y } = cellXY(idx);
            const routeIdx = route.indexOf(idx);
            const isStart = idx === route[0];
            const isFinish = idx === route[route.length - 1];
            const showReveal = isReveal && routeIdx >= 0;
            const showTraced = isTrace && routeIdx >= 0 && routeIdx < traceCount;

            let fill = '#E2E8F0';
            let stroke = '#CBD5E1';
            if (isStart) {
              fill = '#0F766E';
              stroke = '#115E59';
            } else if (showTraced) {
              fill = '#0D9488';
              stroke = '#0F766E';
            } else if (showReveal) {
              fill = '#7C3AED';
              stroke = '#6D28D9';
            } else if (isFinish) {
              fill = '#EEF2FF';
              stroke = '#4F46E5';
            }

            return (
              <g key={idx}>
                <rect x={x} y={y} width="26" height="26" rx="6" fill={fill} stroke={stroke} strokeWidth="1.8" />
                {isStart && (
                  <text x={x + 13} y={y + 17} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">
                    S
                  </text>
                )}
                {isFinish && (
                  <text
                    x={x + 13}
                    y={y + 17}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="800"
                    fill={showTraced || showReveal ? '#FFFFFF' : '#4338CA'}
                  >
                    F
                  </text>
                )}
              </g>
            );
          })}

          {isTrace && <DemoPointer x={headXY.x + 14} y={headXY.y + 14} tapping />}
        </svg>
      );
    }
  }
};

export const GameIntroDemo: React.FC<GameIntroDemoProps> = ({
  gameId,
  videoUrl,
  reducedMotion = false,
}) => {
  const { isHindi } = useLanguage();
  const [playing, setPlaying] = useState(!reducedMotion);
  const [progress, setProgress] = useState(reducedMotion ? 0.55 : 0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const elapsedRef = useRef<number>(reducedMotion ? DEMO_DURATION_MS * 0.55 : 0);
  const lastFrameRef = useRef<number>(performance.now());

  // Reset cleanly when switching games
  useEffect(() => {
    const startP = reducedMotion ? 0.55 : 0;
    elapsedRef.current = DEMO_DURATION_MS * startP;
    setProgress(startP);
    setPlaying(!reducedMotion);
  }, [gameId, reducedMotion]);

  // Smooth rAF loop for animated SVG walkthroughs
  useEffect(() => {
    if (videoUrl || !playing) return;
    lastFrameRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(250, now - lastFrameRef.current));
      lastFrameRef.current = now;
      elapsedRef.current = (elapsedRef.current + dt) % DEMO_DURATION_MS;
      setProgress(Math.max(0, Math.min(0.9999, elapsedRef.current / DEMO_DURATION_MS)));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, videoUrl]);

  const handleTogglePlay = () => {
    audioService.play('click');
    if (videoUrl && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
      return;
    }
    setPlaying((prev) => !prev);
  };

  const handleReplay = () => {
    audioService.play('click');
    if (videoUrl && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play();
      setPlaying(true);
      return;
    }
    elapsedRef.current = 0;
    setProgress(0);
    setPlaying(true);
  };

  const elapsedSec = Math.floor(progress * (DEMO_DURATION_MS / 1000));
  const totalSec = Math.round(DEMO_DURATION_MS / 1000);
  const liveCaption = getCaptionForProgress(gameId, progress);

  return (
    <div className="rounded-2xl border border-border bg-white overflow-hidden shadow-xs">
      {/* Compact Header strip */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink">
          <Film className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
          {isHindi ? 'त्वरित डेमो' : 'Quick Demo'}
        </span>
        <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500">
          {isHindi ? `${totalSec} सेकंड डेमो` : `${totalSec}s demo`}
          {reducedMotion && !playing ? (isHindi ? ' · स्थिर' : ' · Static') : ''}
        </span>
      </div>

      {/* Capped 16:9 Viewport (max-h-36 sm:max-h-48 so Start Exercise stays visible) */}
      <div className="relative h-32 sm:h-44 max-h-36 sm:max-h-48 w-full bg-slate-50 overflow-hidden flex items-center justify-center">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            muted
            loop
            playsInline
            autoPlay={!reducedMotion}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setProgress(v.currentTime / v.duration);
            }}
            className="h-full w-full object-contain"
          />
        ) : (
          <AnimatedSvgWalkthrough gameId={gameId} progress={progress} />
        )}
      </div>

      {/* Compact Video-Style Transport Bar & Caption */}
      <div className="border-t border-slate-100 bg-white px-3 py-2 space-y-1.5">
        {/* Progress Scrubber */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-primary-600"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-slate-700 leading-snug flex-1 min-w-[140px] truncate">
            {liveCaption}
          </p>

          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono text-[10px] tabular-nums text-slate-500 mr-1">
              0:0{elapsedSec}/0:0{totalSec}
            </span>
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? 'Pause visual demo' : 'Play visual demo'}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 text-[11px] font-bold text-ink hover:bg-slate-100"
            >
              {playing ? (
                <>
                  <Pause className="h-3 w-3 text-primary-700" aria-hidden="true" />
                  <span>{isHindi ? 'रोकें' : 'Pause'}</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 text-primary-700" aria-hidden="true" />
                  <span>{isHindi ? 'चलाएं' : 'Play'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReplay}
              aria-label="Replay visual demo"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
