import React, { useMemo, useState, useEffect, useRef } from 'react';
import { MediaItem, resolveMediaType } from '../types';
import { useSocial } from '../context/SocialContext';
import { X, Download, Share2, Award } from './Icons';
import { haptics } from '../services/haptics';

interface KinoDnaModalProps {
  watchlist: MediaItem[];
  watchedMovies: number[];
  watchedEpisodes: Record<number, number[]>;
  manuallyWatchedShows: number[];
  language: string;
  onClose: () => void;
  onNotify?: (msg: string, type?: 'success' | 'info') => void;
}

const GENRE_LABELS_DE: Record<number, string> = {
  28: 'Action',
  12: 'Abenteuer',
  16: 'Animation',
  35: 'Komödie',
  80: 'Krimi',
  99: 'Doku',
  18: 'Drama',
  10751: 'Familie',
  14: 'Fantasy',
  36: 'Historie',
  27: 'Horror',
  10402: 'Musik',
  9648: 'Mystery',
  10749: 'Romanze',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'Krieg',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
};

const GENRE_LABELS_EN: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
};

function deriveArchetype(topGenreId: number | null, totalWatched: number, isDe: boolean): string {
  if (totalWatched === 0) return isDe ? 'Kino-Entdecker' : 'Cinema Explorer';
  if (topGenreId === 878 || topGenreId === 10765) return isDe ? 'Welten-Architekt' : 'World Architect';
  if (topGenreId === 53 || topGenreId === 80 || topGenreId === 9648)
    return isDe ? 'Noir-Detektiv' : 'Noir Detective';
  if (topGenreId === 18) return isDe ? 'Auteur-Kenner' : 'Auteur Connoisseur';
  if (topGenreId === 27) return isDe ? 'Mitternachts-Kurator' : 'Midnight Curator';
  if (topGenreId === 35) return isDe ? 'Feingeist-Humorist' : 'Sharp Wit Curator';
  if (topGenreId === 28 || topGenreId === 12 || topGenreId === 10759)
    return isDe ? 'Blockbuster-Regisseur' : 'Spectacle Director';
  if (topGenreId === 16) return isDe ? 'Animations-Visionär' : 'Animation Visionary';
  if (topGenreId === 99) return isDe ? 'Dokumentar-Chronist' : 'Documentary Chronicler';
  return isDe ? 'Kino-Kurator' : 'Cinema Curator';
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const KinoDnaModal: React.FC<KinoDnaModalProps> = ({
  watchlist,
  watchedMovies,
  watchedEpisodes,
  manuallyWatchedShows,
  language,
  onClose,
  onNotify,
}) => {
  const isDe = language.toLowerCase().startsWith('de');
  const { myProfile } = useSocial();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const stats = useMemo(() => {
    const totalMoviesWatched = watchedMovies.length;
    const totalEpisodesWatched = Object.values(watchedEpisodes).reduce(
      (sum, eps) => sum + (Array.isArray(eps) ? eps.length : 0),
      0
    );
    const totalShowsCompleted = manuallyWatchedShows.length;
    const estimatedHours = Math.round(
      totalMoviesWatched * 2 + totalEpisodesWatched * 0.75 + totalShowsCompleted * 8
    );

    const genreCounts = new Map<number, number>();
    for (const item of watchlist) {
      const ids = item.genre_ids || [];
      for (const gid of ids) {
        genreCounts.set(gid, (genreCounts.get(gid) || 0) + 1);
      }
    }

    const sortedGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const labelMap = isDe ? GENRE_LABELS_DE : GENRE_LABELS_EN;
    const topGenres = sortedGenres.map(([gid, count]) => ({
      id: gid,
      name: labelMap[gid] || 'Cinema',
      count,
    }));

    const watchedSet = new Set(watchedMovies);
    const showsSet = new Set(manuallyWatchedShows);

    // Pick top 4 visual posters (prioritizing watched + highest rated)
    const rankedPosters = [...watchlist]
      .filter((item) => Boolean(item.poster_path))
      .sort((a, b) => {
        const aWatched =
          resolveMediaType(a) === 'tv' ? showsSet.has(a.id) : watchedSet.has(a.id);
        const bWatched =
          resolveMediaType(b) === 'tv' ? showsSet.has(b.id) : watchedSet.has(b.id);
        if (aWatched !== bWatched) return aWatched ? -1 : 1;
        return (b.vote_average || 0) - (a.vote_average || 0);
      })
      .slice(0, 4);

    const archetype = deriveArchetype(
      topGenres[0]?.id ?? null,
      totalMoviesWatched + totalEpisodesWatched + totalShowsCompleted,
      isDe
    );

    return {
      totalMoviesWatched,
      totalEpisodesWatched,
      totalShowsCompleted,
      totalWatchlist: watchlist.length,
      estimatedHours,
      topGenres,
      rankedPosters,
      archetype,
    };
  }, [watchlist, watchedMovies, watchedEpisodes, manuallyWatchedShows, isDe]);

  useEffect(() => {
    let cancelled = false;

    async function renderCard() {
      setRendering(true);
      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Read user's active CSS accent color (stored as space-separated RGB triplet, e.g. "99 102 241")
      const rawAccent =
        getComputedStyle(document.documentElement)
          .getPropertyValue('--accent-color')
          .trim() || '99 102 241';
      const rgbParts = rawAccent.split(/\s+/).filter(Boolean);
      const accentSolid =
        rgbParts.length === 3 ? `rgb(${rgbParts.join(', ')})` : rawAccent;
      const accentGlow =
        rgbParts.length === 3 ? `rgba(${rgbParts.join(', ')}, 0.16)` : `${rawAccent}26`;

      // 1. Pure Obsidian Background with ultra-subtle radial top light
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, 1080, 1920);

      const topGlow = ctx.createRadialGradient(540, 180, 40, 540, 260, 760);
      topGlow.addColorStop(0, accentGlow);
      topGlow.addColorStop(1, 'rgba(5,5,7,0)');
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, 1080, 900);

      // Subtle architectural outer frame
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 48, 48, 984, 1824, 40);
      ctx.stroke();

      // 2. Top Editorial Wordmark & Year
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('MovieJournal', 96, 134);

      const yearLabel = `KINO-DNA · ${new Date().getFullYear()}`;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 24px "JetBrains Mono", monospace';
      const yWidth = ctx.measureText(yearLabel).width;
      ctx.fillText(yearLabel, 984 - yWidth, 132);

      // Hairline divider
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(96, 168, 888, 1.5);

      // 3. Archetype Headline & Handle
      ctx.fillStyle = accentSolid;
      ctx.font = '600 26px "JetBrains Mono", monospace';
      ctx.fillText(`@${myProfile?.handle || 'cinephile'}`, 96, 240);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 84px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(stats.archetype, 96, 338, 888);

      // Accent rule
      ctx.fillStyle = accentSolid;
      ctx.fillRect(96, 376, 96, 5);

      // 4. 4-Poster Editorial Gallery (loaded through SSRF-locked /api/poster-proxy)
      const posterImgs = await Promise.all(
        stats.rankedPosters.map((item) =>
          item.poster_path
            ? loadImageSafe(`/api/poster-proxy?path=${encodeURIComponent(item.poster_path)}`)
            : Promise.resolve(null)
        )
      );

      if (cancelled) return;

      const cardGap = 24;
      const cardW = (888 - cardGap * 3) / 4;
      const cardH = cardW * 1.5;
      const galleryY = 434;

      for (let idx = 0; idx < 4; idx++) {
        const x = 96 + idx * (cardW + cardGap);
        const item = stats.rankedPosters[idx];
        const img = posterImgs[idx];

        ctx.save();
        drawRoundedRect(ctx, x, galleryY, cardW, cardH, 18);
        ctx.clip();

        if (img) {
          ctx.drawImage(img, x, galleryY, cardW, cardH);
        } else {
          ctx.fillStyle = '#121216';
          ctx.fillRect(x, galleryY, cardW, cardH);
          if (item) {
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.font = '600 22px "DM Sans", sans-serif';
            ctx.fillText((item.title || item.name || '').slice(0, 14), x + 16, galleryY + cardH / 2);
          }
        }
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.5;
        drawRoundedRect(ctx, x, galleryY, cardW, cardH, 18);
        ctx.stroke();
      }

      // 5. Key Metrics Grid (3 clean obsidian cards, tabular figures)
      const metricsY = galleryY + cardH + 72;
      const metricW = (888 - 32) / 3;
      const metricH = 220;

      const metrics = [
        {
          value: String(stats.totalMoviesWatched),
          label: isDe ? 'FILME GESEHEN' : 'MOVIES WATCHED',
        },
        {
          value: String(stats.totalEpisodesWatched),
          label: isDe ? 'EPISODEN' : 'EPISODES',
        },
        {
          value: `${stats.estimatedHours}h`,
          label: isDe ? 'KINOZEIT' : 'WATCH TIME',
        },
      ];

      metrics.forEach((m, idx) => {
        const mx = 96 + idx * (metricW + 16);
        ctx.fillStyle = '#101014';
        drawRoundedRect(ctx, mx, metricsY, metricW, metricH, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 72px "JetBrains Mono", monospace';
        ctx.fillText(m.value, mx + 32, metricsY + 118);

        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.font = '600 20px "DM Sans", sans-serif';
        ctx.fillText(m.label, mx + 32, metricsY + 174);
      });

      // 6. Top Genres Editorial Bars
      const genresY = metricsY + metricH + 78;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(isDe ? 'SIGNATUR-GENRES' : 'SIGNATURE GENRES', 96, genresY);

      const displayGenres =
        stats.topGenres.length > 0
          ? stats.topGenres
          : [
              { id: 18, name: 'Drama', count: 3 },
              { id: 878, name: 'Sci-Fi', count: 2 },
              { id: 53, name: 'Thriller', count: 1 },
            ];
      const maxGenreCount = Math.max(1, displayGenres[0].count);

      displayGenres.forEach((g, idx) => {
        const rowY = genresY + 56 + idx * 108;
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 34px "DM Sans", sans-serif';
        ctx.fillText(g.name, 96, rowY);

        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.font = '600 26px "JetBrains Mono", monospace';
        const cntStr = `${g.count} ${isDe ? 'Titel' : 'titles'}`;
        const cntW = ctx.measureText(cntStr).width;
        ctx.fillText(cntStr, 984 - cntW, rowY);

        // Bar track
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        drawRoundedRect(ctx, 96, rowY + 22, 888, 12, 6);
        ctx.fill();

        // Bar fill
        const fillW = Math.max(84, Math.round((g.count / maxGenreCount) * 888));
        ctx.fillStyle = idx === 0 ? accentSolid : 'rgba(255,255,255,0.75)';
        drawRoundedRect(ctx, 96, rowY + 22, fillW, 12, 6);
        ctx.fill();
      });

      // 7. Footer Colophon
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(96, 1740, 888, 1.5);

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 24px "DM Sans", sans-serif';
      ctx.fillText(
        isDe
          ? `${stats.totalWatchlist} Titel in meiner Mediathek`
          : `${stats.totalWatchlist} titles in my library`,
        96,
        1804
      );

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      const brandUrl = 'moviejournal.app';
      const bW = ctx.measureText(brandUrl).width;
      ctx.fillText(brandUrl, 984 - bW, 1804);

      if (!cancelled) {
        setDataUrl(canvas.toDataURL('image/png'));
        setRendering(false);
      }
    }

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [stats, myProfile?.handle, isDe]);

  const handleDownload = () => {
    if (!dataUrl) return;
    haptics.medium();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `moviejournal-kino-dna-${myProfile?.handle || 'card'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify?.(isDe ? 'Kino-DNA als PNG gespeichert' : 'Cinema DNA saved as PNG', 'success');
  };

  const handleShare = async () => {
    if (!dataUrl) return;
    haptics.medium();
    setSharing(true);
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `moviejournal-kino-dna.png`, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Meine Kino-DNA — MovieJournal',
          text: isDe
            ? `Mein Filmgeschmack auf MovieJournal: ${stats.archetype}`
            : `My cinema taste on MovieJournal: ${stats.archetype}`,
          files: [file],
        });
      } else {
        handleDownload();
      }
    } catch {
      // User canceled share sheet
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[170] bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#0E0E11] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto no-scrollbar shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white">
              <Award size={18} />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">
                {isDe ? 'Deine Kino-DNA' : 'Your Cinema DNA'}
              </h3>
              <p className="text-xs text-zinc-400">
                {isDe ? '9:16 Story-Card · 1080 × 1920 px' : '9:16 Story Card · 1080 × 1920 px'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-11 h-11 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Hidden high-res canvas */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Live 9:16 Preview */}
        <div className="mx-auto w-full max-w-[280px] aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
          {rendering || !dataUrl ? (
            <div className="w-full h-full cinema-shimmer" />
          ) : (
            <img
              src={dataUrl}
              alt="Kino-DNA Story Card"
              className="w-full h-full object-contain"
            />
          )}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={rendering || !dataUrl}
            onClick={handleDownload}
            className="py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
          >
            <Download size={15} />
            <span>{isDe ? 'PNG sichern' : 'Save PNG'}</span>
          </button>
          <button
            type="button"
            disabled={rendering || !dataUrl || sharing}
            onClick={handleShare}
            className="py-3 rounded-xl bg-white text-black hover:bg-zinc-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
          >
            <Share2 size={15} />
            <span>{isDe ? 'Als Story teilen' : 'Share Story'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
