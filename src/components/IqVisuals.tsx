import React, { useId } from 'react';
import type { MatrixCellSpec, MatrixShape, SpatialBlockSpec } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';

const SingleShape: React.FC<{
  shape: MatrixShape;
  cx: number;
  cy: number;
  r: number;
  fillAttr: string;
  stroke: string;
  rotation: number;
}> = ({ shape, cx, cy, r, fillAttr, stroke, rotation }) => {
  const tf = rotation ? `rotate(${rotation} ${cx} ${cy})` : undefined;
  switch (shape) {
    case 'circle':
      return <circle cx={cx} cy={cy} r={r} fill={fillAttr} stroke={stroke} strokeWidth="2.4" />;
    case 'square':
      return (
        <rect
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          rx={r * 0.2}
          fill={fillAttr}
          stroke={stroke}
          strokeWidth="2.4"
          transform={tf}
        />
      );
    case 'triangle': {
      const pts = `${cx},${cy - r} ${cx + r},${cy + r * 0.85} ${cx - r},${cy + r * 0.85}`;
      return (
        <polygon
          points={pts}
          fill={fillAttr}
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinejoin="round"
          transform={tf}
        />
      );
    }
    case 'diamond': {
      const pts = `${cx},${cy - r} ${cx + r * 0.85},${cy} ${cx},${cy + r} ${cx - r * 0.85},${cy}`;
      return (
        <polygon
          points={pts}
          fill={fillAttr}
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinejoin="round"
          transform={tf}
        />
      );
    }
    case 'plus': {
      const w = r * 0.42;
      const d = `M ${cx - w} ${cy - r} H ${cx + w} V ${cy - w} H ${cx + r} V ${cy + w} H ${cx + w} V ${cy + r} H ${cx - w} V ${cy + w} H ${cx - r} V ${cy - w} H ${cx - w} Z`;
      return (
        <path
          d={d}
          fill={fillAttr}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
          transform={tf}
        />
      );
    }
    case 'star': {
      const inner = r * 0.44;
      const coords: string[] = [];
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : inner;
        coords.push(`${cx + Math.cos(ang) * rad},${cy + Math.sin(ang) * rad}`);
      }
      return (
        <polygon
          points={coords.join(' ')}
          fill={fillAttr}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
          transform={tf}
        />
      );
    }
  }
};

const COLOR_BLIND_CODES: Record<string, string> = {
  '#0D9488': 'T',
  '#4F46E5': 'I',
  '#0F172A': 'S',
  '#D97706': 'A',
};

export const MatrixCellSvg: React.FC<{ spec: MatrixCellSpec; size?: number }> = ({
  spec,
  size = 84,
}) => {
  const patternId = useId();
  const color = spec.color ?? '#0D9488';
  const cbCode = COLOR_BLIND_CODES[color.toUpperCase()] ?? 'C';

  if (spec.mode === 'primitives') {
    const prims = spec.primitives ?? [];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="mx-auto max-w-full h-auto"
      >
        <rect x="6" y="6" width="88" height="88" rx="10" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
        {prims.includes('border-box') && (
          <rect x="18" y="18" width="64" height="64" rx="6" fill="none" stroke={color} strokeWidth="3.2" />
        )}
        {prims.includes('h-line') && (
          <line x1="16" y1="50" x2="84" y2="50" stroke={color} strokeWidth="4" strokeLinecap="round" />
        )}
        {prims.includes('v-line') && (
          <line x1="50" y1="16" x2="50" y2="84" stroke={color} strokeWidth="4" strokeLinecap="round" />
        )}
        {prims.includes('diag-a') && (
          <line x1="20" y1="20" x2="80" y2="80" stroke={color} strokeWidth="3.8" strokeLinecap="round" />
        )}
        {prims.includes('diag-b') && (
          <line x1="80" y1="20" x2="20" y2="80" stroke={color} strokeWidth="3.8" strokeLinecap="round" />
        )}
        {prims.includes('center-ring') && (
          <circle cx="50" cy="50" r="15" fill="none" stroke={color} strokeWidth="3.6" />
        )}
        {prims.includes('dot-tl') && <circle cx="28" cy="28" r="6.5" fill={color} />}
        {prims.includes('dot-tr') && <circle cx="72" cy="28" r="6.5" fill={color} />}
        {prims.includes('dot-bl') && <circle cx="28" cy="72" r="6.5" fill={color} />}
        {prims.includes('dot-br') && <circle cx="72" cy="72" r="6.5" fill={color} />}
        <g className="cb-only">
          <rect x="74" y="10" width="16" height="16" rx="4" fill="#0F172A" />
          <text
            x="82"
            y="22"
            textAnchor="middle"
            fontSize="10"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="monospace"
          >
            {cbCode}
          </text>
        </g>
      </svg>
    );
  }

  const shape = spec.shape ?? 'circle';
  const count = Math.max(1, Math.min(4, spec.count ?? 1));
  const fill = spec.fill ?? 'solid';
  const rot = spec.rotation ?? 0;
  const sizeScale = spec.size === 'sm' ? 0.72 : spec.size === 'lg' ? 1.1 : 0.92;
  const baseR = count === 1 ? 26 * sizeScale : count === 2 ? 16 * sizeScale : 13.5 * sizeScale;

  const positions: Array<[number, number]> =
    count === 1
      ? [[50, 50]]
      : count === 2
        ? [
            [32, 50],
            [68, 50],
          ]
        : count === 3
          ? [
              [50, 30],
              [31, 66],
              [69, 66],
            ]
          : [
              [32, 32],
              [68, 32],
              [32, 68],
              [68, 68],
            ];

  const fillAttr =
    fill === 'solid' ? color : fill === 'outline' ? '#FFFFFF' : `url(#${patternId})`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="mx-auto max-w-full h-auto"
    >
      <defs>
        <pattern
          id={patternId}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="#FFFFFF" />
          <line x1="0" y1="0" x2="0" y2="8" stroke={color} strokeWidth="3.6" />
        </pattern>
      </defs>
      <rect x="6" y="6" width="88" height="88" rx="10" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
      {positions.map(([cx, cy], i) => (
        <SingleShape
          key={i}
          shape={shape}
          cx={cx}
          cy={cy}
          r={baseR}
          fillAttr={fillAttr}
          stroke={color}
          rotation={rot}
        />
      ))}
      <g className="cb-only">
        <rect x="74" y="10" width="16" height="16" rx="4" fill="#0F172A" />
        <text
          x="82"
          y="22"
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill="#FFFFFF"
          fontFamily="monospace"
        >
          {cbCode}
        </text>
      </g>
    </svg>
  );
};

export const MatrixGrid3x3: React.FC<{
  cells: Array<MatrixCellSpec | null>;
  highlightRow?: number | null; // 0, 1, or 2 during "Explain the Rule"
  rowNotes?: [string, string, string];
  filledAnswer?: MatrixCellSpec | null;
}> = ({ cells, highlightRow = null, rowNotes, filledAnswer = null }) => {
  const { isHindi } = useLanguage();
  return (
    <div className="w-full max-w-md mx-auto space-y-2">
      {[0, 1, 2].map((r) => {
        const isHighlighted = highlightRow === r;
        return (
          <div
            key={r}
            className={`rounded-2xl p-1.5 transition-all ${
              isHighlighted
                ? 'bg-secondary-50 ring-2 ring-secondary-500'
                : 'bg-slate-100/70'
            }`}
          >
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((c) => {
                const idx = r * 3 + c;
                const cell = cells[idx];
                if (!cell) {
                  return filledAnswer ? (
                    <div
                      key={idx}
                      className="flex items-center justify-center rounded-xl border-2 border-teal-500 bg-teal-50/70 p-1"
                    >
                      <MatrixCellSvg spec={filledAnswer} size={74} />
                    </div>
                  ) : (
                    <div
                      key={idx}
                      className="flex aspect-square items-center justify-center rounded-xl border-2 border-dashed border-secondary-400 bg-secondary-50/70 font-mono text-2xl font-black text-secondary-700"
                    >
                      ?
                    </div>
                  );
                }
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-center rounded-xl bg-white p-1 border border-slate-200/80"
                  >
                    <MatrixCellSvg spec={cell} size={74} />
                  </div>
                );
              })}
            </div>
            {isHighlighted && rowNotes?.[r] && (
              <p className="mt-1.5 px-2 text-[11px] font-bold text-secondary-800">
                {isHindi ? `पंक्ति ${r + 1}:` : `Row ${r + 1}:`} {rowNotes[r]}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const SpatialSpecSvg: React.FC<{ spec: SpatialBlockSpec; size?: number }> = ({
  spec,
  size = 96,
}) => {
  if (spec.variant === 'paper-fold') {
    const punches = spec.punches ?? [];
    const folds = spec.foldLines ?? [];
    const cellStep = 22;
    const offset = 16;
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className="mx-auto">
        <rect x="14" y="14" width="92" height="92" rx="8" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.2" />
        {/* Fold crease lines */}
        {folds.includes('vertical') && (
          <line x1="60" y1="14" x2="60" y2="106" stroke="#4F46E5" strokeWidth="1.8" strokeDasharray="4 3" />
        )}
        {folds.includes('horizontal') && (
          <line x1="14" y1="60" x2="106" y2="60" stroke="#4F46E5" strokeWidth="1.8" strokeDasharray="4 3" />
        )}
        {/* Punched circular holes */}
        {punches.map(([r, c], idx) => (
          <circle
            key={idx}
            cx={offset + c * cellStep + cellStep / 2}
            cy={offset + r * cellStep + cellStep / 2}
            r="6.2"
            fill="#0F172A"
            stroke="#0D9488"
            strokeWidth="1.8"
          />
        ))}
      </svg>
    );
  }

  // 2D/3D-style shaded block cluster rotation
  const cells = spec.cells;
  if (cells.length === 0) return null;
  const maxR = Math.max(...cells.map((c) => c[0]));
  const maxC = Math.max(...cells.map((c) => c[1]));
  const wBlocks = maxC + 1;
  const hBlocks = maxR + 1;
  const cellSize = 70 / Math.max(3, spec.gridSize);
  const startX = 60 - (wBlocks * cellSize) / 2;
  const startY = 60 - (hBlocks * cellSize) / 2;
  const accent = spec.accent ?? '#0D9488';

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className="mx-auto">
      <circle cx="60" cy="60" r="54" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.3" />
      <g transform={`rotate(${spec.angleDeg} 60 60)`}>
        {cells.map(([r, c], i) => {
          const x = startX + c * cellSize + 1;
          const y = startY + r * cellSize + 1;
          const s = cellSize - 2;
          return (
            <g key={`${r}-${c}-${i}`}>
              {/* Subtle 3D extrusion bevel */}
              <rect x={x + 2} y={y + 2} width={s} height={s} rx={3} fill="#0F172A" fillOpacity={0.16} />
              <rect
                x={x}
                y={y}
                width={s}
                height={s}
                rx={3}
                fill={accent}
                stroke="#FFFFFF"
                strokeWidth={1.3}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
};
