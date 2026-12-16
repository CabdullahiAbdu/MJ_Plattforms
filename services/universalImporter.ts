import { MediaItem } from '../types';
import { TmdbService } from './tmdb';

export type ImportSourceFormat =
  | 'letterboxd'
  | 'imdb'
  | 'netflix'
  | 'trakt_json'
  | 'moviejournal_json'
  | 'unknown';

export interface ParsedImportEntry {
  title: string;
  year?: number;
  mediaType: 'movie' | 'tv' | 'unknown';
  targetBucket: 'watchlist' | 'watched';
  tmdbId?: number;
  rawDate?: string;
}

export interface ParsedImportResult {
  format: ImportSourceFormat;
  label: string;
  entries: ParsedImportEntry[];
  nativePayload?: {
    watchlist?: MediaItem[];
    watchedMovies?: number[];
    manuallyWatchedShows?: number[];
  };
}

/**
 * Zero-dependency RFC-4180 compliant CSV parser.
 * Handles UTF-8 BOM, quoted values, escaped double-quotes, and CRLF/LF newlines.
 */
export function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return rows;
}

function normalizeNetflixTitle(rawTitle: string): { title: string; mediaType: 'movie' | 'tv' } {
  const trimmed = rawTitle.trim();
  const seriesPattern =
    /:\s*(Staffel|Season|Teil|Part|Miniserie|Limited Series|Folge|Episode|Kapitel|Chapter|Buch|Book)\b/i;

  if (seriesPattern.test(trimmed)) {
    const base = trimmed.split(':')[0].trim();
    return { title: base || trimmed, mediaType: 'tv' };
  }

  // If title has >= 2 colons (e.g. "Breaking Bad: Season 2: Pilot"), first segment is almost always series name
  const colonCount = (trimmed.match(/:/g) || []).length;
  if (colonCount >= 2) {
    return { title: trimmed.split(':')[0].trim() || trimmed, mediaType: 'tv' };
  }

  return { title: trimmed, mediaType: 'movie' };
}

function parseYear(raw?: string | number | null): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const num = Number(String(raw).trim().slice(0, 4));
  if (Number.isInteger(num) && num >= 1888 && num <= 2035) return num;
  return undefined;
}

/**
 * Parses Letterboxd CSV, IMDb CSV, Netflix Viewing Activity CSV, Trakt/TV Time JSON,
 * or MovieJournal backup JSON into a normalized import result.
 */
export function parseUniversalImportFile(
  rawContent: string,
  fileName = ''
): ParsedImportResult {
  const cleanName = fileName.toLowerCase();
  const trimmed = rawContent.trim();

  if (!trimmed) {
    return { format: 'unknown', label: 'Unbekanntes Format', entries: [] };
  }

  // 1. JSON formats (MovieJournal Backup, Trakt, TV Time)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);

      // Native MovieJournal backup JSON
      if (
        parsed &&
        !Array.isArray(parsed) &&
        (Array.isArray(parsed.watchlist) || Array.isArray(parsed.watchedMovies))
      ) {
        const wl: MediaItem[] = Array.isArray(parsed.watchlist) ? parsed.watchlist : [];
        const watchedMovies: number[] = Array.isArray(parsed.watchedMovies)
          ? parsed.watchedMovies
          : [];
        const manuallyWatchedShows: number[] = Array.isArray(parsed.manuallyWatchedShows)
          ? parsed.manuallyWatchedShows
          : [];

        return {
          format: 'moviejournal_json',
          label: 'MovieJournal Backup (.json)',
          entries: wl.map((item) => ({
            title: item.title || item.name || `#${item.id}`,
            year: parseYear(item.release_date || item.first_air_date),
            mediaType: item.media_type === 'tv' ? 'tv' : 'movie',
            targetBucket: 'watchlist',
            tmdbId: item.id,
          })),
          nativePayload: {
            watchlist: wl,
            watchedMovies,
            manuallyWatchedShows,
          },
        };
      }

      // Trakt / TV Time / Generic JSON array
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.shows)
        ? parsed.shows
        : Array.isArray(parsed?.movies)
        ? parsed.movies
        : [];

      if (list.length > 0) {
        const seen = new Set<string>();
        const entries: ParsedImportEntry[] = [];
        const isWatchlistFile = cleanName.includes('watchlist');

        for (const row of list) {
          if (!row || typeof row !== 'object') continue;
          const movieObj = row.movie && typeof row.movie === 'object' ? row.movie : null;
          const showObj = row.show && typeof row.show === 'object' ? row.show : null;
          const target = movieObj || showObj || row;
          const title = String(target.title || target.name || '').trim();
          if (!title) continue;

          const mediaType: 'movie' | 'tv' | 'unknown' = showObj
            ? 'tv'
            : movieObj
            ? 'movie'
            : String(row.type || target.type || '').toLowerCase().includes('show') ||
              String(row.type || target.type || '').toLowerCase().includes('tv')
            ? 'tv'
            : 'movie';

          const year = parseYear(target.year || target.release_date || target.first_air_date);
          const tmdbId = Number(target?.ids?.tmdb || target?.tmdb_id || target?.tmdbId || 0) || undefined;
          const dedupKey = `${mediaType}:${tmdbId || title.toLowerCase()}:${year || ''}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);

          entries.push({
            title,
            year,
            mediaType,
            targetBucket: isWatchlistFile ? 'watchlist' : 'watched',
            tmdbId,
          });
        }

        if (entries.length > 0) {
          return {
            format: 'trakt_json',
            label: 'Trakt / TV Time (.json)',
            entries,
          };
        }
      }
    } catch {
      // Fall through to CSV parser if JSON parsing failed
    }
  }

  // 2. CSV formats (Letterboxd, IMDb, Netflix)
  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    return { format: 'unknown', label: 'Unbekanntes Format', entries: [] };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const dataRows = rows.slice(1);

  // 2a. Letterboxd CSV: Date, Name, Year, Letterboxd URI
  const lbNameIdx = headers.indexOf('name');
  const lbYearIdx = headers.indexOf('year');
  const hasLetterboxdUri = headers.some((h) => h.includes('letterboxd'));
  if (lbNameIdx !== -1 && (hasLetterboxdUri || lbYearIdx !== -1)) {
    const isWatchlist = cleanName.includes('watchlist');
    const seen = new Set<string>();
    const entries: ParsedImportEntry[] = [];

    for (const row of dataRows) {
      const title = (row[lbNameIdx] || '').trim();
      if (!title) continue;
      const year = lbYearIdx !== -1 ? parseYear(row[lbYearIdx]) : undefined;
      const key = `${title.toLowerCase()}:${year || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);

      entries.push({
        title,
        year,
        mediaType: 'movie',
        targetBucket: isWatchlist ? 'watchlist' : 'watched',
      });
    }

    return {
      format: 'letterboxd',
      label: isWatchlist ? 'Letterboxd Watchlist (.csv)' : 'Letterboxd Export (.csv)',
      entries,
    };
  }

  // 2b. IMDb CSV: Const, ..., Title, ..., Title Type, ..., Year
  const imdbTitleIdx = headers.indexOf('title');
  const imdbTypeIdx = headers.indexOf('title type');
  const imdbConstIdx = headers.indexOf('const');
  const imdbYearIdx = headers.indexOf('year');
  if (imdbTitleIdx !== -1 && (imdbConstIdx !== -1 || imdbTypeIdx !== -1)) {
    const isWatchlist = cleanName.includes('watchlist');
    const seen = new Set<string>();
    const entries: ParsedImportEntry[] = [];

    for (const row of dataRows) {
      const title = (row[imdbTitleIdx] || '').trim();
      if (!title) continue;
      const rawType = (imdbTypeIdx !== -1 ? row[imdbTypeIdx] : '').toLowerCase();
      const mediaType: 'movie' | 'tv' =
        rawType.includes('tv') || rawType.includes('series') || rawType.includes('mini')
          ? 'tv'
          : 'movie';
      const year = imdbYearIdx !== -1 ? parseYear(row[imdbYearIdx]) : undefined;
      const key = `${mediaType}:${title.toLowerCase()}:${year || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);

      entries.push({
        title,
        year,
        mediaType,
        targetBucket: isWatchlist ? 'watchlist' : 'watched',
      });
    }

    return {
      format: 'imdb',
      label: isWatchlist ? 'IMDb Watchlist (.csv)' : 'IMDb Export (.csv)',
      entries,
    };
  }

  // 2c. Netflix Viewing Activity CSV: Title, Date
  const netflixTitleIdx = headers.indexOf('title');
  const netflixDateIdx = headers.indexOf('date');
  if (netflixTitleIdx !== -1 && (netflixDateIdx !== -1 || headers.length <= 3)) {
    const seen = new Set<string>();
    const entries: ParsedImportEntry[] = [];

    for (const row of dataRows) {
      const rawTitle = (row[netflixTitleIdx] || '').trim();
      if (!rawTitle) continue;
      const normalized = normalizeNetflixTitle(rawTitle);
      const key = `${normalized.mediaType}:${normalized.title.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      entries.push({
        title: normalized.title,
        mediaType: normalized.mediaType,
        targetBucket: 'watched',
        rawDate: netflixDateIdx !== -1 ? row[netflixDateIdx] : undefined,
      });
    }

    return {
      format: 'netflix',
      label: 'Netflix Verlauf (.csv)',
      entries,
    };
  }

  return { format: 'unknown', label: 'Unbekanntes Format', entries: [] };
}

export interface ResolvedImportOutput {
  watchlistItems: MediaItem[];
  watchedMovieIds: number[];
  watchedShowIds: number[];
  matchedCount: number;
  skippedCount: number;
}

/**
 * Resolves parsed CSV/JSON entries against TMDB search in throttled batches.
 */
export async function resolveImportEntriesWithTmdb(
  parsed: ParsedImportResult,
  tmdb: TmdbService,
  options?: {
    maxItems?: number;
    onProgress?: (done: number, total: number, matched: number) => void;
    signal?: AbortSignal;
  }
): Promise<ResolvedImportOutput> {
  // Fast path: Native MovieJournal JSON needs no TMDB lookups
  if (parsed.format === 'moviejournal_json' && parsed.nativePayload) {
    const wl = parsed.nativePayload.watchlist || [];
    const wm = parsed.nativePayload.watchedMovies || [];
    const ws = parsed.nativePayload.manuallyWatchedShows || [];
    options?.onProgress?.(wl.length, wl.length, wl.length + wm.length + ws.length);
    return {
      watchlistItems: wl,
      watchedMovieIds: wm,
      watchedShowIds: ws,
      matchedCount: wl.length + wm.length + ws.length,
      skippedCount: 0,
    };
  }

  const maxItems = options?.maxItems ?? 150;
  const slice = parsed.entries.slice(0, maxItems);
  const total = slice.length;

  const watchlistItems: MediaItem[] = [];
  const watchedMovieIds: number[] = [];
  const watchedShowIds: number[] = [];
  const seenKeys = new Set<string>();

  let done = 0;
  let matchedCount = 0;
  let skippedCount = 0;

  const BATCH_SIZE = 4;

  for (let i = 0; i < slice.length; i += BATCH_SIZE) {
    if (options?.signal?.aborted) break;
    const batch = slice.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (entry) => {
        if (options?.signal?.aborted) return;
        try {
          let resolved: MediaItem | null = null;

          if (entry.tmdbId && entry.mediaType !== 'unknown') {
            const detail =
              entry.mediaType === 'tv'
                ? await tmdb.getTvDetails(entry.tmdbId).catch(() => null)
                : await tmdb.getMovieDetails(entry.tmdbId).catch(() => null);
            if (detail) {
              resolved = {
                id: detail.id,
                title: (detail as any).title,
                name: (detail as any).name,
                poster_path: detail.poster_path,
                backdrop_path: detail.backdrop_path,
                overview: detail.overview,
                vote_average: detail.vote_average,
                release_date: (detail as any).release_date,
                first_air_date: (detail as any).first_air_date,
                genre_ids: (detail.genres || []).map((g) => g.id),
                media_type: entry.mediaType,
              };
            }
          }

          if (!resolved) {
            const searchRes = await tmdb.multiSearch(entry.title, 1);
            const candidates = (searchRes.results || []).filter((r) => {
              if (r.media_type !== 'movie' && r.media_type !== 'tv') return false;
              if (entry.mediaType !== 'unknown' && r.media_type !== entry.mediaType) return false;
              return true;
            });

            if (candidates.length > 0) {
              // Prefer exact year match when year is available
              const best =
                (entry.year
                  ? candidates.find((c) => {
                      const cYear = parseYear(c.release_date || c.first_air_date);
                      return cYear === entry.year;
                    })
                  : null) || candidates[0];
              resolved = best;
            }
          }

          if (resolved && resolved.id) {
            const mType: 'movie' | 'tv' = resolved.media_type === 'tv' ? 'tv' : 'movie';
            const key = `${mType}:${resolved.id}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              watchlistItems.push({ ...resolved, media_type: mType });
              if (entry.targetBucket === 'watched') {
                if (mType === 'tv') {
                  watchedShowIds.push(resolved.id);
                } else {
                  watchedMovieIds.push(resolved.id);
                }
              }
              matchedCount++;
            }
          } else {
            skippedCount++;
          }
        } catch {
          skippedCount++;
        } finally {
          done++;
          options?.onProgress?.(done, total, matchedCount);
        }
      })
    );
  }

  return {
    watchlistItems,
    watchedMovieIds,
    watchedShowIds,
    matchedCount,
    skippedCount,
  };
}
