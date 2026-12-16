import React, { useEffect, useState } from 'react';
import { TmdbService } from '../services/tmdb';
import { BrandLogo, LogoMorphPhase } from './BrandLogo';
import { CinemaProjectorStage } from './CinemaProjectorStage';

interface IntroOpenerProps {
  tmdb: TmdbService;
  region: string;
  onComplete: () => void;
}

/**
 * Crisp ~1.2s Apple-style Launch Reveal (no Skip button, zero friction).
 */
export const IntroOpener: React.FC<IntroOpenerProps> = ({ tmdb, onComplete }) => {
  const [logoPhase, setLogoPhase] = useState<LogoMorphPhase>('camera-spin');
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const tMorphToM = window.setTimeout(() => setLogoPhase('morph-to-m'), 220);
    const tStartWriting = window.setTimeout(() => setLogoPhase('writing'), 440);
    const tComplete = window.setTimeout(() => setLogoPhase('complete'), 1020);
    const tExit = window.setTimeout(() => setIsExiting(true), 1060);
    const tDone = window.setTimeout(() => onComplete(), 1280);

    return () => {
      window.clearTimeout(tMorphToM);
      window.clearTimeout(tStartWriting);
      window.clearTimeout(tComplete);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[250] bg-black overflow-hidden flex items-center justify-center px-[var(--fluid-page-px)] select-none transition-opacity duration-200 ease-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <CinemaProjectorStage tmdb={tmdb} />

      <div
        className={`relative z-20 flex flex-col items-center justify-center transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isExiting ? 'scale-[1.015] opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        <BrandLogo size="lg" phase={logoPhase} />
      </div>
    </div>
  );
};
