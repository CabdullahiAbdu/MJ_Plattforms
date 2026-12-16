import React, { useState, useEffect, useMemo } from 'react';
import { MediaItem, Rect } from '../types';
import { TmdbService } from '../services/tmdb';

interface TransitorProps {
  item: MediaItem;
  initialRect: Rect;
  tmdb: TmdbService;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Transitor
 * ---------
 * Pure 60fps GPU-compositor card-to-detail sheet transition.
 * Animates exclusively `transform` and `opacity` (zero layout thrash, zero runtime <style> tags)
 * with an Apple-crisp 260ms spring curve.
 */
export const Transitor: React.FC<TransitorProps> = ({
  initialRect,
  onClose,
  children,
}) => {
  const [phase, setPhase] = useState<'entering' | 'open' | 'closing'>('entering');

  // Lock background scroll cleanly while overlay is mounted
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Trigger compositor-only expansion on the very next paint frame
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPhase('open');
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClose = () => {
    if (phase === 'closing') return;
    setPhase('closing');
    window.setTimeout(onClose, 220);
  };

  // Compute subtle directional origin vector from the tapped card without animating width/height
  const originTransform = useMemo(() => {
    if (typeof window === 'undefined' || !initialRect) {
      return 'translate3d(0, 24px, 0) scale(0.96)';
    }
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const cardCx = initialRect.left + initialRect.width / 2;
    const cardCy = initialRect.top + initialRect.height / 2;
    const dx = Math.max(-72, Math.min(72, (cardCx - vw / 2) * 0.22));
    const dy = Math.max(-64, Math.min(84, (cardCy - vh / 2) * 0.22));
    return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.94)`;
  }, [initialRect]);

  const content = React.Children.map(children, (child) => {
    if (React.isValidElement(child)) {
      return React.cloneElement(child as React.ReactElement<any>, {
        onBack: handleClose,
      });
    }
    return child;
  });

  const isVisible = phase === 'open';

  return (
    <div className="fixed inset-0 z-[100]">
      <div
        className={`absolute inset-0 bg-black/85 backdrop-blur-md transition-opacity duration-200 ease-out ${
          isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={handleClose}
      />

      <div
        data-scroll-container="transitor"
        style={{
          transform: isVisible ? 'translate3d(0, 0, 0) scale(1)' : originTransform,
          opacity: isVisible ? 1 : 0,
          transition:
            phase === 'closing'
              ? 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1), opacity 180ms ease-out'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out',
          willChange: 'transform, opacity',
        }}
        className="fixed inset-0 z-[101] bg-black overflow-y-auto overflow-x-hidden no-scrollbar ios-touch-rail"
      >
        {content}
      </div>
    </div>
  );
};