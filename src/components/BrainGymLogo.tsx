import React from 'react';

interface BrainGymLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export const BrainGymLogo: React.FC<BrainGymLogoProps> = ({
  size = 'md',
  showText = true,
  subtitle,
}) => {
  const iconDims =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';
  const titleSize =
    size === 'sm'
      ? 'text-base'
      : size === 'lg'
        ? 'text-3xl sm:text-4xl'
        : 'text-lg';

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`relative flex ${iconDims} shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-secondary-600 shadow-card`}
      >
        <svg
          viewBox="0 0 64 64"
          className="h-[72%] w-[72%]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Left Brain Hemisphere */}
          <path
            d="M29 14C21.5 14 16 19.2 16 25.8C16 29.2 17.5 32.2 20 34.3C18 36.8 17 39.8 17 43C17 49.4 22.4 54 29 54H30.5V14H29Z"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Right Brain Hemisphere */}
          <path
            d="M35 14C42.5 14 48 19.2 48 25.8C48 29.2 46.5 32.2 44 34.3C46 36.8 47 39.8 47 43C47 49.4 41.6 54 35 54H33.5V14H35Z"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Cognitive Pulse Wave */}
          <path
            d="M19 34H25L28 27L32 41L36 29L39 34H45"
            stroke="#CCFBF1"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Crown Spark */}
          <circle cx="32" cy="9" r="3" fill="#CCFBF1" />
        </svg>
      </div>
      {showText && (
        <div className="text-left">
          <p className={`${titleSize} font-extrabold tracking-tight text-ink leading-tight`}>
            Brain Gym
          </p>
          {subtitle && (
            <p className="text-xs sm:text-sm font-medium text-slate-500 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
