import React, { useEffect, useRef } from 'react';
import { Crown, Trophy, Download, RotateCcw, Sparkles, X, Award } from 'lucide-react';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

interface CelebrationFireworksProps {
  open: boolean;
  pillarOrGameName: string;
  domain: 'iq' | 'cognitive';
  reducedMotion: boolean;
  onDownloadCertificate: () => void;
  onReplayLevel10: () => void;
  onClose: () => void;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  kind: 'spark' | 'confetti';
  rotation: number;
  vRot: number;
}

const PALETTE = ['#F59E0B', '#FBBF24', '#0D9488', '#4F46E5', '#10B981', '#F43F5E', '#38BDF8'];

export const CelebrationFireworks: React.FC<CelebrationFireworksProps> = ({
  open,
  pillarOrGameName,
  domain,
  reducedMotion,
  onDownloadCertificate,
  onReplayLevel10,
  onClose,
}) => {
  const { isHindi } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Trigger celebratory Web Audio fanfare & Escape handler
  useEffect(() => {
    if (!open) return;
    audioService.play('grandMaster');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Lightweight 60fps HTML5 Canvas Fireworks & Crackers Particle Engine
  useEffect(() => {
    if (!open || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: SparkParticle[] = [];

    const spawnBurst = (cx: number, cy: number, count = 42) => {
      const primaryColor = PALETTE[Math.floor(Math.random() * PALETTE.length)]!;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 5.2;
        const isConfetti = i % 3 === 0;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (isConfetti ? 1.2 : 0.4),
          alpha: 1,
          decay: isConfetti ? 0.008 + Math.random() * 0.006 : 0.014 + Math.random() * 0.012,
          size: isConfetti ? 4 + Math.random() * 3.5 : 2 + Math.random() * 2.5,
          color: Math.random() < 0.65 ? primaryColor : PALETTE[Math.floor(Math.random() * PALETTE.length)]!,
          kind: isConfetti ? 'confetti' : 'spark',
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
        });
      }
    };

    // Immediate opening salvo of fireworks
    spawnBurst(width * 0.25, height * 0.28, 46);
    spawnBurst(width * 0.75, height * 0.26, 46);
    spawnBurst(width * 0.5, height * 0.2, 54);

    let lastBurstTs = performance.now();

    const frame = (now: number) => {
      // Soft transparent trail clear
      ctx.clearRect(0, 0, width, height);

      if (now - lastBurstTs >= 720 && particles.length < 260) {
        lastBurstTs = now;
        const bx = width * (0.15 + Math.random() * 0.7);
        const by = height * (0.14 + Math.random() * 0.38);
        spawnBurst(bx, by, 38);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]!;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + (p.kind === 'confetti' ? 0.065 : 0.09);
        p.alpha -= p.decay;
        p.rotation += p.vRot;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;

        if (p.kind === 'confetti') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, reducedMotion]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/80 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-5 backdrop-blur-sm overflow-y-auto overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grandmaster-title"
    >
      {/* Fullscreen Canvas Fireworks Layer OR Crisp Static Starburst under Reduced Motion */}
      {reducedMotion ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 800 600"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-55"
        >
          <g strokeLinecap="round">
            <line x1="150" y1="120" x2="150" y2="78" stroke="#FBBF24" strokeWidth="3.5" />
            <line x1="150" y1="120" x2="188" y2="96" stroke="#10B981" strokeWidth="3" />
            <line x1="150" y1="120" x2="184" y2="148" stroke="#38BDF8" strokeWidth="3" />
            <line x1="150" y1="120" x2="114" y2="146" stroke="#F43F5E" strokeWidth="3" />
            <line x1="150" y1="120" x2="112" y2="96" stroke="#F59E0B" strokeWidth="3" />
            <circle cx="150" cy="120" r="6" fill="#FDE68A" />

            <line x1="650" y1="130" x2="650" y2="86" stroke="#F59E0B" strokeWidth="3.5" />
            <line x1="650" y1="130" x2="690" y2="108" stroke="#4F46E5" strokeWidth="3" />
            <line x1="650" y1="130" x2="684" y2="162" stroke="#14B8A6" strokeWidth="3" />
            <line x1="650" y1="130" x2="612" y2="158" stroke="#FBBF24" strokeWidth="3" />
            <line x1="650" y1="130" x2="610" y2="106" stroke="#F43F5E" strokeWidth="3" />
            <circle cx="650" cy="130" r="6" fill="#FDE68A" />
          </g>
        </svg>
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
        />
      )}

      {/* Celebratory Golden Crest Card */}
      <div className="relative z-10 w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto overflow-x-hidden rounded-3xl border-2 border-amber-400/80 bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 p-5 sm:p-8 text-center text-white shadow-2xl space-y-4 sm:space-y-5 my-auto">
        <button
          type="button"
          onClick={() => {
            audioService.play('click');
            onClose();
          }}
          aria-label="Close celebration"
          className="absolute top-3 right-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Glowing Golden Crown & Trophy Crest */}
        <div className="flex flex-col items-center pt-1">
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 shadow-[0_0_40px_rgba(245,158,11,0.55)]">
            <Crown className="h-12 w-12 text-slate-950 drop-shadow-sm" aria-hidden="true" />
            <span className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-slate-900 bg-emerald-400 text-slate-950 shadow-md">
              <Trophy className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-400/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {isHindi ? '100% सटीकता · सर्वोच्च कठिन स्तर' : '100% Accuracy · Maximum Difficulty'}
          </span>
        </div>

        <div className="space-y-2">
          <h2
            id="grandmaster-title"
            className="text-2xl sm:text-3xl font-black tracking-tight text-amber-300 leading-tight"
          >
            {isHindi
              ? 'गोल्ड ग्रैंडमास्टर — लेवल 10 में 100% जीत!'
              : 'GRAND MASTER — Level 10 Perfected!'}
          </h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            {isHindi ? (
              <>
                कठिनतम लेवल पर 100% सही उत्तर — आपने{' '}
                <strong className="text-white">{pillarOrGameName}</strong> के हर नियम में महारत हासिल कर ली है!
              </>
            ) : (
              <>
                100% Accuracy at Maximum Difficulty — You conquered every rule family in{' '}
                <strong className="text-white">{pillarOrGameName}</strong>!
              </>
            )}
          </p>
        </div>

        {/* Unlocked Permanent Badge Pill */}
        <div className="mx-auto flex items-center justify-center gap-2.5 rounded-2xl border border-amber-400/40 bg-white/10 px-4 py-3 text-left">
          <Award className="h-6 w-6 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              {isHindi ? 'स्थायी बैज अनलॉक हुआ' : 'Permanent Badge Unlocked'}
            </p>
            <p className="text-xs text-slate-200">
              {isHindi
                ? `लेवल 10 गोल्ड ग्रैंडमास्टर (${domain === 'iq' ? 'IQ लैब' : 'दिमागी लैब'} · ${pillarOrGameName}) आपकी प्रोफ़ाइल और PDF रिपोर्ट में सेव हो गया है।`
                : `Level 10 Grandmaster (${domain === 'iq' ? 'IQ Lab' : 'Cognitive Lab'} · ${pillarOrGameName}) saved to your profile & PDF reports.`}
            </p>
          </div>
        </div>

        {/* Celebratory Actions */}
        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onDownloadCertificate();
            }}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 px-5 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-105 active:scale-[0.99] transition-all"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {isHindi
                ? 'महारत प्रमाण-पत्र डाउनलोड करें (PDF)'
                : 'Share / Download Mastery Certificate (PDF)'}
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onClose();
              }}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20"
            >
              {isHindi ? 'अभ्यास जारी रखें' : 'Continue Exploring'}
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onReplayLevel10();
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/20 px-4 text-sm font-bold text-teal-200 hover:bg-teal-500/30"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{isHindi ? 'लेवल 10 फिर खेलें' : 'Replay Level 10'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
