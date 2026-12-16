import React, { useState, useRef, useEffect } from 'react';
import { MediaItem } from '../types';
import { TmdbService } from '../services/tmdb';
import {
  ParsedImportResult,
  parseUniversalImportFile,
  resolveImportEntriesWithTmdb,
} from '../services/universalImporter';
import { Upload, X, Check, AlertCircle } from './Icons';
import { haptics } from '../services/haptics';

interface UniversalImportModalProps {
  tmdb: TmdbService;
  language: string;
  onClose: () => void;
  onMerge: (payload: {
    watchlistItems?: MediaItem[];
    watchedMovieIds?: number[];
    watchedShowIds?: number[];
  }) => { addedWatchlist: number; addedWatched: number };
  onNotify: (msg: string, type?: 'success' | 'info') => void;
}

export const UniversalImportModal: React.FC<UniversalImportModalProps> = ({
  tmdb,
  language,
  onClose,
  onMerge,
  onNotify,
}) => {
  const isDe = language.toLowerCase().startsWith('de');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; matched: number }>({
    done: 0,
    total: 0,
    matched: 0,
  });
  const [summary, setSummary] = useState<{
    addedWatchlist: number;
    addedWatched: number;
    skipped: number;
  } | null>(null);

  const handleFileSelected = (file: File) => {
    setParseError(null);
    setSummary(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const result = parseUniversalImportFile(text, file.name);
      if (result.format === 'unknown' || result.entries.length === 0) {
        setParsed(null);
        setParseError(
          isDe
            ? 'Format nicht erkannt. Unterstützt: Letterboxd (.csv), IMDb (.csv), Netflix Verlauf (.csv), Trakt / MovieJournal (.json).'
            : 'Unsupported file format. Supported: Letterboxd (.csv), IMDb (.csv), Netflix Viewing History (.csv), Trakt / MovieJournal (.json).'
        );
        return;
      }
      setParsed(result);
    };
    reader.readAsText(file);
  };

  const handleStartImport = async () => {
    if (!parsed) return;
    haptics.medium();
    setImporting(true);
    setSummary(null);
    const controller = new AbortController();
    abortRef.current = controller;

    const total = Math.min(parsed.entries.length, 150);
    setProgress({ done: 0, total, matched: 0 });

    try {
      const resolved = await resolveImportEntriesWithTmdb(parsed, tmdb, {
        maxItems: 150,
        signal: controller.signal,
        onProgress: (done, t, matched) => {
          setProgress({ done, total: t, matched });
        },
      });

      const merged = onMerge({
        watchlistItems: resolved.watchlistItems,
        watchedMovieIds: resolved.watchedMovieIds,
        watchedShowIds: resolved.watchedShowIds,
      });

      setSummary({
        addedWatchlist: merged.addedWatchlist,
        addedWatched: merged.addedWatched,
        skipped: resolved.skippedCount,
      });

      onNotify(
        isDe
          ? `Import abgeschlossen: ${merged.addedWatchlist} Titel hinzugefügt`
          : `Import complete: ${merged.addedWatchlist} titles added`,
        'success'
      );
    } catch {
      setParseError(
        isDe
          ? 'Beim Abgleich mit TMDB ist ein Fehler aufgetreten.'
          : 'An error occurred while matching titles.'
      );
    } finally {
      setImporting(false);
      abortRef.current = null;
    }
  };

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        abortRef.current?.abort();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-[170] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-lg bg-[#0E0E11] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 max-h-[88dvh] overflow-y-auto no-scrollbar shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white tracking-tight">
              {isDe ? 'Bibliothek importieren' : 'Universal Library Importer'}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {isDe
                ? 'Wechsle nahtlos von Letterboxd, IMDb, Netflix oder Trakt.'
                : 'Switch seamlessly from Letterboxd, IMDb, Netflix, or Trakt.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-11 h-11 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Supported Sources Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-medium text-zinc-300">
          {['Letterboxd CSV', 'IMDb CSV', 'Netflix CSV', 'Trakt / JSON'].map((src) => (
            <div
              key={src}
              className="px-2.5 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-center"
            >
              {src}
            </div>
          ))}
        </div>

        {/* File Drop / Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelected(file);
            e.target.value = '';
          }}
        />

        {!importing && !summary && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-8 px-4 rounded-2xl border border-dashed border-white/20 hover:border-white/40 bg-black/40 hover:bg-white/[0.03] transition-colors flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-white/[0.08] flex items-center justify-center text-white">
              <Upload size={20} />
            </div>
            <div className="text-sm font-semibold text-white">
              {fileName ||
                (isDe ? 'CSV- oder JSON-Datei auswählen' : 'Select CSV or JSON file')}
            </div>
            <div className="text-xs text-zinc-500 max-w-xs">
              {isDe
                ? 'Alle Dateien werden lokal im Browser eingelesen. Bestehende Einträge werden niemals überschrieben.'
                : 'Files are parsed locally in your browser. Existing titles are never overwritten.'}
            </div>
          </button>
        )}

        {parseError && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 flex items-start gap-2.5 text-xs text-red-300">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Parsed Preview */}
        {parsed && !importing && !summary && (
          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">
                {isDe ? 'Erkanntes Format' : 'Detected format'}
              </span>
              <span className="text-xs font-semibold text-white">{parsed.label}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">
                {isDe ? 'Gefundene Titel' : 'Titles detected'}
              </span>
              <span className="text-xs font-mono tabular-nums text-white font-bold">
                {parsed.entries.length}
                {parsed.entries.length > 150 &&
                  (isDe ? ' (erste 150 pro Durchlauf)' : ' (first 150 per batch)')}
              </span>
            </div>

            <div className="pt-2 border-t border-white/[0.08] space-y-1 max-h-28 overflow-y-auto no-scrollbar">
              {parsed.entries.slice(0, 6).map((entry, idx) => (
                <div
                  key={`${entry.title}-${idx}`}
                  className="flex items-center justify-between text-xs text-zinc-300"
                >
                  <span className="truncate pr-2">{entry.title}</span>
                  <span className="font-mono text-[11px] text-zinc-500 shrink-0 tabular-nums">
                    {entry.year || (entry.mediaType === 'tv' ? 'Serie' : 'Film')}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleStartImport}
              className="w-full py-3 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              {isDe
                ? `Jetzt abgleichen & importieren (${Math.min(parsed.entries.length, 150)})`
                : `Match & Import Now (${Math.min(parsed.entries.length, 150)})`}
            </button>
          </div>
        )}

        {/* Active Progress */}
        {importing && (
          <div className="p-5 rounded-2xl bg-black/50 border border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                {isDe ? 'Gleiche Titel mit TMDB ab…' : 'Matching titles with TMDB…'}
              </span>
              <span className="font-mono tabular-nums text-zinc-300">
                {progress.done} / {progress.total} ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
              <span>
                {isDe
                  ? `${progress.matched} Titel eindeutig zugeordnet`
                  : `${progress.matched} titles matched`}
              </span>
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="text-zinc-300 hover:text-white underline underline-offset-4"
              >
                {isDe ? 'Stoppen' : 'Stop'}
              </button>
            </div>
          </div>
        )}

        {/* Completion Summary */}
        {summary && (
          <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-300 font-bold text-sm">
              <Check size={18} strokeWidth={3} />
              <span>{isDe ? 'Import erfolgreich abgeschlossen' : 'Import Complete'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.08]">
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {summary.addedWatchlist}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {isDe ? 'Neu in Mediathek' : 'Added to Library'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.08]">
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {summary.addedWatched}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {isDe ? 'Als gesehen' : 'Marked Watched'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.08]">
                <div className="font-mono text-lg font-bold text-zinc-400 tabular-nums">
                  {summary.skipped}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {isDe ? 'Übersprungen' : 'Skipped'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-3 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              {isDe ? 'Fertig' : 'Done'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
