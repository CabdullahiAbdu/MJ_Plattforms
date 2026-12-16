import React, { useEffect, useState, useMemo } from 'react';
import { MediaItem, WatchProvider, resolveMediaType } from '../types';
import { TmdbService } from '../services/tmdb';
import { SafeImage } from './SafeImage';
import { TrendingUp, Check } from './Icons';

interface AboHopperPanelProps {
  watchlist: MediaItem[];
  watchedMovies: number[];
  manuallyWatchedShows: number[];
  userProviders: number[];
  region: string;
  tmdb: TmdbService;
}

interface ProviderPriceInfo {
  name: string;
  monthlyEur: number;
  logoPath?: string;
}

// Realistic DACH Standard Monthly Pricing (EUR)
const DACH_PROVIDER_PRICES: Record<number, ProviderPriceInfo> = {
  8: { name: 'Netflix', monthlyEur: 13.99 },
  9: { name: 'Amazon Prime Video', monthlyEur: 8.99 },
  337: { name: 'Disney+', monthlyEur: 9.99 },
  350: { name: 'Apple TV+', monthlyEur: 9.99 },
  30: { name: 'WOW', monthlyEur: 9.98 },
  531: { name: 'Paramount+', monthlyEur: 7.99 },
  298: { name: 'RTL+', monthlyEur: 8.99 },
  304: { name: 'Joyn+', monthlyEur: 6.99 },
  283: { name: 'Crunchyroll', monthlyEur: 6.99 },
  11: { name: 'MUBI', monthlyEur: 11.99 },
  1899: { name: 'Max / HBO', monthlyEur: 9.99 },
};

// Module-level cache keyed by `${region}:${mediaType}:${id}` so switching tabs stays instant
const providerAvailabilityCache = new Map<string, WatchProvider[]>();

export const AboHopperPanel: React.FC<AboHopperPanelProps> = ({
  watchlist,
  watchedMovies,
  manuallyWatchedShows,
  userProviders,
  region,
  tmdb,
}) => {
  const isDe = tmdb.getLanguage().toLowerCase().startsWith('de');
  const effectiveRegion = (region || 'DE').toUpperCase();

  const unwatchedWatchlist = useMemo(() => {
    const movieSet = new Set(watchedMovies);
    const showSet = new Set(manuallyWatchedShows);
    return watchlist
      .filter((item) => {
        const mType = resolveMediaType(item);
        return mType === 'tv' ? !showSet.has(item.id) : !movieSet.has(item.id);
      })
      .slice(0, 24);
  }, [watchlist, watchedMovies, manuallyWatchedShows]);

  const [loading, setLoading] = useState(false);
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, WatchProvider[]>>({});

  useEffect(() => {
    let cancelled = false;
    if (unwatchedWatchlist.length === 0) {
      setAvailabilityMap({});
      setLoading(false);
      return;
    }

    async function hydrateProviders() {
      const next: Record<string, WatchProvider[]> = {};
      const missing: Array<{ key: string; id: number; mType: 'movie' | 'tv' }> = [];

      for (const item of unwatchedWatchlist) {
        const mType: 'movie' | 'tv' = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
        const key = `${effectiveRegion}:${mType}:${item.id}`;
        const cached = providerAvailabilityCache.get(key);
        if (cached) {
          next[key] = cached;
        } else {
          missing.push({ key, id: item.id, mType });
        }
      }

      if (missing.length === 0) {
        setAvailabilityMap(next);
        setLoading(false);
        return;
      }

      setLoading(true);
      const BATCH = 4;
      for (let i = 0; i < missing.length; i += BATCH) {
        if (cancelled) return;
        const slice = missing.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async ({ key, id, mType }) => {
            try {
              const regional = await tmdb.getWatchProviders(id, mType);
              const flatrate = Array.isArray(regional?.flatrate) ? regional.flatrate : [];
              providerAvailabilityCache.set(key, flatrate);
              next[key] = flatrate;
            } catch {
              providerAvailabilityCache.set(key, []);
              next[key] = [];
            }
          })
        );
      }

      if (!cancelled) {
        setAvailabilityMap({ ...next });
        setLoading(false);
      }
    }

    hydrateProviders();
    return () => {
      cancelled = true;
    };
  }, [unwatchedWatchlist, effectiveRegion, tmdb]);

  const analysis = useMemo(() => {
    const providerStats = new Map<
      number,
      {
        providerId: number;
        name: string;
        logoPath: string;
        monthlyEur: number;
        titles: MediaItem[];
        isActiveSub: boolean;
      }
    >();

    for (const item of unwatchedWatchlist) {
      const mType: 'movie' | 'tv' = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
      const key = `${effectiveRegion}:${mType}:${item.id}`;
      const flatrate = availabilityMap[key] || [];
      const seenForItem = new Set<number>();

      for (const prov of flatrate) {
        if (seenForItem.has(prov.provider_id)) continue;
        seenForItem.add(prov.provider_id);

        const priceInfo = DACH_PROVIDER_PRICES[prov.provider_id];
        const existing = providerStats.get(prov.provider_id);
        if (existing) {
          existing.titles.push(item);
        } else {
          providerStats.set(prov.provider_id, {
            providerId: prov.provider_id,
            name: priceInfo?.name || prov.provider_name,
            logoPath: prov.logo_path || '',
            monthlyEur: priceInfo?.monthlyEur ?? 9.99,
            titles: [item],
            isActiveSub: userProviders.includes(prov.provider_id),
          });
        }
      }
    }

    // Ensure user's currently active DACH subscriptions appear even if 0 titles matched
    for (const pid of userProviders) {
      if (!providerStats.has(pid) && DACH_PROVIDER_PRICES[pid]) {
        providerStats.set(pid, {
          providerId: pid,
          name: DACH_PROVIDER_PRICES[pid].name,
          logoPath: '',
          monthlyEur: DACH_PROVIDER_PRICES[pid].monthlyEur,
          titles: [],
          isActiveSub: true,
        });
      }
    }

    const ranked = Array.from(providerStats.values()).sort((a, b) => {
      if (b.titles.length !== a.titles.length) return b.titles.length - a.titles.length;
      return a.monthlyEur - b.monthlyEur;
    });

    const pausableSubs = ranked.filter((r) => r.isActiveSub && r.titles.length <= 1);
    const potentialMonthlySavings = pausableSubs.reduce((sum, s) => sum + s.monthlyEur, 0);
    const topPick = ranked.find((r) => r.titles.length > 0) || null;
    const currentMonthlySpend = ranked
      .filter((r) => r.isActiveSub)
      .reduce((sum, s) => sum + s.monthlyEur, 0);

    return {
      ranked: ranked.slice(0, 8),
      pausableSubs,
      potentialMonthlySavings,
      topPick,
      currentMonthlySpend,
    };
  }, [availabilityMap, unwatchedWatchlist, effectiveRegion, userProviders]);

  if (unwatchedWatchlist.length === 0) {
    return (
      <div className="px-[var(--fluid-page-px)]">
        <div className="rounded-2xl bg-[#0E0E11] border border-white/10 p-8 text-center space-y-2 max-w-xl mx-auto">
          <h3 className="font-display text-lg font-bold text-white">
            {isDe ? 'Noch keine offenen Watchlist-Titel' : 'No unwatched watchlist titles yet'}
          </h3>
          <p className="text-sm text-zinc-400">
            {isDe
              ? 'Merke dir zuerst einige Filme oder Serien. Der Abo-Hopper berechnet dann automatisch, welches Streaming-Abo sich diesen Monat am meisten lohnt.'
              : 'Save a few unwatched movies or series first. Abo-Hopper will calculate which streaming subscription gives you the highest value this month.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-[var(--fluid-page-px)] space-y-6 max-w-5xl mx-auto">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#0E0E11] border border-white/10 space-y-1">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
            {isDe ? `Top-Abo (${effectiveRegion})` : `Top Pick (${effectiveRegion})`}
          </div>
          <div className="font-display text-lg font-bold text-white truncate">
            {loading ? '…' : analysis.topPick?.name || '—'}
          </div>
          <div className="text-xs text-zinc-400 tabular-nums">
            {analysis.topPick
              ? isDe
                ? `${analysis.topPick.titles.length} deiner Titel · ${(
                    analysis.topPick.monthlyEur / Math.max(1, analysis.topPick.titles.length)
                  ).toFixed(2)} € / Titel`
                : `${analysis.topPick.titles.length} of your titles · €${(
                    analysis.topPick.monthlyEur / Math.max(1, analysis.topPick.titles.length)
                  ).toFixed(2)} / title`
              : isDe
              ? 'Analysiere Flatrate-Angebote'
              : 'Analyzing flatrate availability'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0E0E11] border border-white/10 space-y-1">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
            {isDe ? 'Mögliche Ersparnis / Monat' : 'Potential Monthly Savings'}
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {loading ? '…' : `${analysis.potentialMonthlySavings.toFixed(2).replace('.', ',')} €`}
          </div>
          <div className="text-xs text-zinc-400">
            {analysis.pausableSubs.length > 0
              ? isDe
                ? `${analysis.pausableSubs.length} aktive Abos kaum genutzt`
                : `${analysis.pausableSubs.length} active subs underused`
              : isDe
              ? 'Deine gewählten Abos passen gut'
              : 'Your active subscriptions match well'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0E0E11] border border-white/10 space-y-1">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
            {isDe ? 'Geprüfte Watchlist' : 'Analyzed Watchlist'}
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {unwatchedWatchlist.length}
          </div>
          <div className="text-xs text-zinc-400 tabular-nums">
            {analysis.currentMonthlySpend > 0
              ? isDe
                ? `Aktuelle Abos: ca. ${analysis.currentMonthlySpend.toFixed(2).replace('.', ',')} €/Monat`
                : `Active subs: ~€${analysis.currentMonthlySpend.toFixed(2)}/mo`
              : isDe
              ? 'Wähle aktive Abos in den Einstellungen'
              : 'Select active subscriptions in Settings'}
          </div>
        </div>
      </div>

      {/* Provider Efficiency List */}
      <section className="rounded-2xl bg-[#0E0E11] border border-white/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-zinc-300" />
            <h3 className="font-display text-sm font-bold text-white">
              {isDe
                ? `Abo-Effizienz für deine Merkliste (${effectiveRegion})`
                : `Subscription Efficiency (${effectiveRegion})`}
            </h3>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
            {loading
              ? isDe
                ? 'Lade Anbieter…'
                : 'Loading…'
              : `${analysis.ranked.length} ${isDe ? 'Dienste' : 'services'}`}
          </span>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl cinema-shimmer" />
            ))}
          </div>
        ) : analysis.ranked.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-400">
            {isDe
              ? 'Für diese Region wurden aktuell keine Flatrate-Anbieter zu deinen offenen Titeln gefunden.'
              : 'No flatrate streaming offers found for your current unwatched titles in this region.'}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {analysis.ranked.map((entry, idx) => {
              const costPerTitle =
                entry.titles.length > 0 ? entry.monthlyEur / entry.titles.length : null;
              const recommendation =
                idx === 0 && entry.titles.length >= 2
                  ? isDe
                    ? 'Diesen Monat aktivieren'
                    : 'Activate this month'
                  : entry.isActiveSub && entry.titles.length <= 1
                  ? isDe
                    ? 'Pausieren empfohlen'
                    : 'Consider pausing'
                  : entry.isActiveSub
                  ? isDe
                    ? 'Aktiv & sinnvoll'
                    : 'Active & worth it'
                  : isDe
                  ? 'Optional'
                  : 'Optional';

              return (
                <div
                  key={entry.providerId}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {entry.logoPath ? (
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                        <SafeImage
                          src={tmdb.getImageUrl(entry.logoPath, 'w200')}
                          fallbackTitle={entry.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/10 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {entry.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {entry.name}
                        </span>
                        {entry.isActiveSub && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                            <Check size={12} strokeWidth={3} />
                            {isDe ? 'Aktiv' : 'Active'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400 truncate mt-0.5">
                        {entry.titles.length > 0
                          ? entry.titles
                              .slice(0, 3)
                              .map((t) => t.title || t.name)
                              .join(' · ')
                          : isDe
                          ? 'Keine offenen Titel deiner Watchlist im Katalog'
                          : 'No unwatched titles from your watchlist'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono text-sm font-bold text-white tabular-nums">
                        {entry.titles.length} {isDe ? 'Titel' : 'titles'}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {entry.monthlyEur.toFixed(2).replace('.', ',')} €/M
                        {costPerTitle !== null &&
                          ` · ${costPerTitle.toFixed(2).replace('.', ',')} €/T`}
                      </div>
                    </div>

                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        idx === 0 && entry.titles.length >= 2
                          ? 'text-emerald-400'
                          : entry.isActiveSub && entry.titles.length <= 1
                          ? 'text-amber-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {recommendation}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Transparent Freemium -> Pro Early-Access Roadmap Strip */}
      <section className="rounded-2xl bg-[#0E0E11] border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-accent">
            MovieJournal Pro · Early Access
          </div>
          <h4 className="font-display text-base font-bold text-white">
            {isDe
              ? 'Automatischer 3-Monats-Abo-Rotationsplan'
              : 'Automated 3-Month Subscription Rotation Plan'}
          </h4>
          <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
            {isDe
              ? 'Der Basis-Abo-Hopper ist dauerhaft kostenlos. Mit dem kommenden MovieJournal Pro-Abo erhältst du zusätzlich Kündigungs-Erinnerungen, erweiterte Jahres-Kino-Statistiken und automatische 90-Tage-Rotationspläne.'
              : 'The core Abo-Hopper is free forever. MovieJournal Pro will add cancellation reminders, deep annual cinema analytics, and automated 90-day rotation schedules.'}
          </p>
        </div>
        <div className="shrink-0 text-xs font-mono text-zinc-400 border border-white/10 rounded-lg px-3 py-2 bg-black/40 text-center">
          {isDe ? 'In Vorbereitung' : 'Coming Soon'}
        </div>
      </section>
    </div>
  );
};
