import React from 'react';

export type LogoMorphPhase =
  | 'camera-spin'
  | 'morph-to-m'
  | 'writing'
  | 'complete';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /**
   * Crisp Apple-grade ~1.1s Brand Reveal:
   * 1. 'camera-spin' (0.00s - 0.24s): Minimalist aperture icon settles
   * 2. 'morph-to-m'  (0.24s - 0.46s): Aperture blades unfold into architectural 'M'
   * 3. 'writing'     (0.46s - 1.04s): 'M' glides left while 'ovieJournal' draws smoothly
   * 4. 'complete'    (1.04s+): Full 'MovieJournal' signature locked with 0px shift
   */
  phase?: LogoMorphPhase;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'lg',
  phase = 'complete',
  className = '',
}) => {
  const isSpinning = phase === 'camera-spin';
  const isMorphedToM =
    phase === 'morph-to-m' ||
    phase === 'writing' ||
    phase === 'complete';
  const isWritingOrComplete = phase === 'writing' || phase === 'complete';
  const isActivelyWriting = phase === 'writing';
  const isFullyComplete = phase === 'complete';

  const config = {
    sm: {
      boxStyle: 'clamp(26px, 7.2vw, 34px)',
      svgWidthStyle: 'clamp(118px, 35vw, 166px)',
      svgHeightStyle: 'clamp(36px, 10.8vw, 52px)',
      overlapStyle: 'clamp(-6px, -1.2vw, -4px)',
    },
    md: {
      boxStyle: 'clamp(32px, 9vw, 44px)',
      svgWidthStyle: 'clamp(148px, 45vw, 214px)',
      svgHeightStyle: 'clamp(45px, 13.8vw, 66px)',
      overlapStyle: 'clamp(-7px, -1.4vw, -5px)',
    },
    lg: {
      boxStyle: 'clamp(38px, 11vw, 54px)',
      svgWidthStyle: 'clamp(178px, 56vw, 268px)',
      svgHeightStyle: 'clamp(54px, 17vw, 82px)',
      overlapStyle: 'clamp(-8px, -1.6vw, -5px)',
    },
    xl: {
      boxStyle: 'clamp(38px, 11vw, 54px)',
      svgWidthStyle: 'clamp(178px, 56vw, 268px)',
      svgHeightStyle: 'clamp(54px, 17vw, 82px)',
      overlapStyle: 'clamp(-8px, -1.6vw, -5px)',
    },
  }[size];

  const VB_W = 286;
  const VB_H = 86;
  const FONT_SIZE = 49;

  return (
    <div
      className={`inline-flex items-center justify-center max-w-[90vw] select-none ${className}`}
    >
      <div className="relative flex items-center justify-center max-w-full">
        {/* 1. Monochrome Camera Aperture -> Architectural White 'M' */}
        <div
          style={{ width: config.boxStyle, height: config.boxStyle }}
          className="relative z-10 flex items-center justify-center flex-shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <svg
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full overflow-visible"
          >
            {/* Outer Cinema Camera Lens Ring */}
            <g
              className="origin-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: isSpinning
                  ? 'rotate(0deg) scale(1)'
                  : 'rotate(120deg) scale(1.14)',
                opacity: isSpinning ? 1 : 0,
              }}
            >
              <circle
                cx="50"
                cy="50"
                r="40"
                stroke="#FFFFFF"
                strokeWidth="5"
                strokeOpacity="0.92"
              />
              <circle
                cx="50"
                cy="50"
                r="29"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeDasharray="6 6"
                strokeOpacity="0.5"
              />
              <rect
                x="88"
                y="41"
                width="8"
                height="18"
                rx="3"
                fill="#FFFFFF"
                fillOpacity="0.9"
              />
              <circle cx="50" cy="50" r="4.5" fill="#FFFFFF" />
            </g>

            {/* 4 Pure White Aperture Blades unfolding into 'M' */}
            <g
              className="origin-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: isSpinning
                  ? 'rotate(-120deg) scale(0.78)'
                  : 'rotate(0deg) scale(1)',
              }}
            >
              <rect
                x="14"
                y="16"
                width="12.5"
                height="68"
                rx="6.25"
                fill="#FFFFFF"
                className="transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transformOrigin: '20.25px 50px',
                  transform: isMorphedToM
                    ? 'translate(0px, 0px) rotate(0deg) scaleY(1)'
                    : 'translate(29.75px, -18px) rotate(90deg) scaleY(0.58)',
                }}
              />

              <rect
                x="14"
                y="16"
                width="12.5"
                height="54"
                rx="6.25"
                fill="#FFFFFF"
                className="transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transformOrigin: '20.25px 22.5px',
                  transform: isMorphedToM
                    ? 'translate(3px, 2px) rotate(-33deg) scaleY(1)'
                    : 'translate(11.5px, 27.5px) rotate(0deg) scaleY(0.68)',
                }}
              />

              <rect
                x="73.5"
                y="16"
                width="12.5"
                height="54"
                rx="6.25"
                fill="#FFFFFF"
                className="transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transformOrigin: '79.75px 22.5px',
                  transform: isMorphedToM
                    ? 'translate(-3px, 2px) rotate(33deg) scaleY(1)'
                    : 'translate(-11.5px, 27.5px) rotate(0deg) scaleY(0.68)',
                }}
              />

              <rect
                x="73.5"
                y="16"
                width="12.5"
                height="68"
                rx="6.25"
                fill="#FFFFFF"
                className="transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transformOrigin: '79.75px 50px',
                  transform: isMorphedToM
                    ? 'translate(0px, 0px) rotate(0deg) scaleY(1)'
                    : 'translate(-29.75px, 18px) rotate(90deg) scaleY(0.58)',
                }}
              />
            </g>
          </svg>
        </div>

        {/* 2. Pacifico Handwriting Container ('ovieJournal') */}
        <div
          style={{
            width: isWritingOrComplete ? config.svgWidthStyle : '0px',
            height: config.svgHeightStyle,
            marginLeft: isWritingOrComplete ? config.overlapStyle : '0px',
          }}
          className={`relative overflow-visible transition-[width,margin,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center ${
            isWritingOrComplete
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            preserveAspectRatio="xMinYMid meet"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full overflow-visible"
          >
            <defs>
              <clipPath id={`mj-pen-clip-${size}`}>
                <rect
                  x="0"
                  y="-24"
                  height={VB_H + 48}
                  className={
                    isActivelyWriting
                      ? 'animate-handwriting-clip'
                      : isFullyComplete
                      ? 'w-full'
                      : 'w-0'
                  }
                  style={{
                    width: isFullyComplete ? VB_W + 30 : undefined,
                  }}
                />
              </clipPath>
            </defs>

            <text
              x="6"
              y={VB_H * 0.7}
              fontFamily="'Pacifico', cursive"
              fontSize={FONT_SIZE}
              fill="#FFFFFF"
              clipPath={`url(#mj-pen-clip-${size})`}
              className={
                isActivelyWriting
                  ? 'animate-handwriting-fill'
                  : isFullyComplete
                  ? 'opacity-100'
                  : 'opacity-0'
              }
              style={{
                letterSpacing: '0.02em',
              }}
            >
              ovieJournal
            </text>

            <path
              d={`M ${VB_W * 0.35} ${VB_H * 0.88} Q ${VB_W * 0.66} ${
                VB_H * 0.81
              } ${VB_W * 0.94} ${VB_H * 0.86}`}
              stroke="#FFFFFF"
              strokeOpacity="0.6"
              strokeWidth="1.35"
              strokeLinecap="round"
              className={
                isActivelyWriting
                  ? 'animate-signature-flourish'
                  : isFullyComplete
                  ? 'opacity-60'
                  : 'opacity-0'
              }
              style={{
                strokeDasharray: 220,
                strokeDashoffset: isFullyComplete ? 0 : undefined,
              }}
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
