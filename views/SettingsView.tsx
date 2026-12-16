import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TmdbService } from '../services/tmdb';
import { WatchProvider } from '../types';
import {
  Globe,
  Trash2,
  Check,
  Palette,
  MapPin,
  Download,
  Upload,
  LogOut,
  ChevronRight,
  Tv,
  X,
  Search,
  User as UserIcon,
  Shield,
  Key,
  Copy,
  RefreshCw,
  Zap,
  Wifi,
  Play,
  Info,
  Users,
} from '../components/Icons';
import { SafeImage } from '../components/SafeImage';
import { UniversalImportModal } from '../components/UniversalImportModal';
import { MediaItem } from '../types';
import { useSocial } from '../context/SocialContext';
import {
  User,
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  TwoFactorSetupResponse,
  deleteUserAccountAndCloudData,
} from '../services/firebase';
import { haptics } from '../services/haptics';

interface SettingsViewProps {
  tmdb: TmdbService;
  currentLanguage: string;
  setLanguage: (lang: string) => void;
  currentRegion: string;
  setRegion: (reg: string) => void;
  onResetLibrary: () => void;
  onExportLibrary: () => string;
  onImportLibrary: (rawJson: string) => { ok: boolean; count: number; error?: string };
  onMergeImportedLibrary?: (payload: {
    watchlistItems?: MediaItem[];
    watchedMovieIds?: number[];
    watchedShowIds?: number[];
  }) => { addedWatchlist: number; addedWatched: number };
  onOpenFriends?: () => void;
  onNotify: (msg: string, type?: 'success' | 'info') => void;
  currentTheme: string;
  setTheme: (theme: string) => void;
  userProviders: number[];
  setUserProviders: (providers: number[]) => void;
  autoplay: boolean;
  setAutoplay: (val: boolean) => void;
  dataSaver: boolean;
  setDataSaver: (val: boolean) => void;
  includeAdult: boolean;
  setIncludeAdult: (val: boolean) => void;
  currentUser: User | null;
  isCloudSynced: boolean;
  openAuthModal: () => void;
  logoutUser: () => Promise<void>;
}

const LANGUAGES = [
  { code: 'de-DE', name: 'Deutsch', subtitle: 'Deutschland' },
  { code: 'en-US', name: 'English', subtitle: 'United States' },
  { code: 'en-GB', name: 'English', subtitle: 'United Kingdom' },
  { code: 'fr-FR', name: 'Français', subtitle: 'France' },
  { code: 'es-ES', name: 'Español', subtitle: 'España' },
  { code: 'it-IT', name: 'Italiano', subtitle: 'Italia' },
  { code: 'ja-JP', name: '日本語', subtitle: '日本' },
];

const REGIONS = [
  { code: 'DE', nameDe: 'Deutschland', nameEn: 'Germany', flag: '🇩🇪' },
  { code: 'AT', nameDe: 'Österreich', nameEn: 'Austria', flag: '🇦🇹' },
  { code: 'CH', nameDe: 'Schweiz', nameEn: 'Switzerland', flag: '🇨🇭' },
  { code: 'US', nameDe: 'Vereinigte Staaten', nameEn: 'United States', flag: '🇺🇸' },
  { code: 'GB', nameDe: 'Großbritannien', nameEn: 'United Kingdom', flag: '🇬🇧' },
  { code: 'FR', nameDe: 'Frankreich', nameEn: 'France', flag: '🇫🇷' },
  { code: 'ES', nameDe: 'Spanien', nameEn: 'Spain', flag: '🇪🇸' },
  { code: 'IT', nameDe: 'Italien', nameEn: 'Italy', flag: '🇮🇹' },
  { code: 'JP', nameDe: 'Japan', nameEn: 'Japan', flag: '🇯🇵' },
];

const THEMES = [
  { id: 'indigo', nameDe: 'Indigo', nameEn: 'Indigo', swatch: '#6366f1' },
  { id: 'crimson', nameDe: 'Karmesin', nameEn: 'Crimson', swatch: '#e11d48' },
  { id: 'gold', nameDe: 'Gold', nameEn: 'Gold', swatch: '#f59e0b' },
  { id: 'emerald', nameDe: 'Smaragd', nameEn: 'Emerald', swatch: '#10b981' },
  { id: 'violet', nameDe: 'Violett', nameEn: 'Violet', swatch: '#8b5cf6' },
];

const FALLBACK_PROVIDERS: WatchProvider[] = [
  { provider_id: 8, provider_name: 'Netflix', logo_path: '/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg', display_priority: 1 },
  { provider_id: 9, provider_name: 'Amazon Prime Video', logo_path: '/pvske1MyAoymrs5bguRfVqYiM9a.jpg', display_priority: 2 },
  { provider_id: 337, provider_name: 'Disney Plus', logo_path: '/97yvRBw1GzX7fXprcF80er19ot.jpg', display_priority: 3 },
  { provider_id: 350, provider_name: 'Apple TV+', logo_path: '/2E03IAZsX4ZaUqM7tXlctEPMGWS.jpg', display_priority: 4 },
  { provider_id: 30, provider_name: 'WOW', logo_path: '/d9c78F6p4E63V7X3kR1C3wP8b5W.jpg', display_priority: 5 },
  { provider_id: 531, provider_name: 'Paramount+', logo_path: '/h5DcR0J2EESLitnhR8xLG1QymTE.jpg', display_priority: 6 },
  { provider_id: 283, provider_name: 'Crunchyroll', logo_path: '/mXeC4TrcgdU6ltE9bCBCEORwSQR.jpg', display_priority: 7 },
  { provider_id: 298, provider_name: 'RTL+', logo_path: '/3hI22hp7YDZXyrmXVqDGnVivNTI.jpg', display_priority: 8 },
  { provider_id: 304, provider_name: 'Joyn', logo_path: '/tJqmTmQ8jp9WfyaZfApHK8lSywA.jpg', display_priority: 9 },
  { provider_id: 11, provider_name: 'MUBI', logo_path: '/fj9Y8iIMFUC6952HwxbGixTQPb7.jpg', display_priority: 10 },
];

type SheetType =
  | 'providers'
  | 'region'
  | 'language'
  | 'twoFactor'
  | 'legal'
  | 'iosInstall'
  | null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  tmdb,
  currentLanguage,
  setLanguage,
  currentRegion,
  setRegion,
  onResetLibrary,
  onExportLibrary,
  onImportLibrary,
  onMergeImportedLibrary,
  onOpenFriends,
  onNotify,
  currentTheme,
  setTheme,
  userProviders,
  setUserProviders,
  autoplay,
  setAutoplay,
  dataSaver,
  setDataSaver,
  includeAdult,
  setIncludeAdult,
  currentUser,
  isCloudSynced,
  openAuthModal,
  logoutUser,
}) => {
  const { myProfile } = useSocial();
  const [activeSheet, setActiveSheet] = useState<SheetType>(null);
  const [isUniversalImportOpen, setIsUniversalImportOpen] = useState(false);
  const [availableProviders, setAvailableProviders] = useState<WatchProvider[]>(FALLBACK_PROVIDERS);
  const [providerSearch, setProviderSearch] = useState('');
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [confirmingAccountDelete, setConfirmingAccountDelete] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // PWA / Home Screen Install Prompt State
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandaloneApp, setIsStandaloneApp] = useState<boolean>(false);
  const [isIosDevice, setIsIosDevice] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      window.location.protocol === 'capacitor:';
    setIsStandaloneApp(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIosDevice(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandaloneApp(true);
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Two-Factor Auth (2FA) State
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(false);
  const [remainingBackupCodes, setRemainingBackupCodes] = useState<number>(0);
  const [twoFactorSetupData, setTwoFactorSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [twoFactorCodeInput, setTwoFactorCodeInput] = useState<string>('');
  const [twoFactorBusy, setTwoFactorBusy] = useState<boolean>(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  const isDe = currentLanguage.toLowerCase().startsWith('de');

  // Close active settings sheet on Escape key
  useEffect(() => {
    if (!activeSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveSheet(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSheet]);

  const refreshSecurityInfo = useCallback(async () => {
    if (!currentUser) return;
    const tfStatus = await getTwoFactorStatus(currentUser);
    setTwoFactorEnabled(tfStatus.twoFactorEnabled);
    setRemainingBackupCodes(tfStatus.remainingBackupCodes);
  }, [currentUser]);

  useEffect(() => {
    refreshSecurityInfo();
  }, [refreshSecurityInfo]);

  useEffect(() => {
    let active = true;
    tmdb
      .getWatchProviderList('movie')
      .then((list) => {
        if (!active) return;
        if (Array.isArray(list) && list.length > 0) {
          const map = new Map<number, WatchProvider>();
          list.forEach((p) => {
            if (p && p.provider_id && p.logo_path) map.set(p.provider_id, p);
          });
          FALLBACK_PROVIDERS.forEach((fb) => {
            if (!map.has(fb.provider_id)) map.set(fb.provider_id, fb);
          });
          setAvailableProviders(
            Array.from(map.values())
              .sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999))
              .slice(0, 32)
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tmdb, currentRegion, currentLanguage]);

  const toggleProvider = (id: number) => {
    if (userProviders.includes(id)) {
      setUserProviders(userProviders.filter((p) => p !== id));
    } else {
      setUserProviders([...userProviders, id]);
    }
  };

  const handleStartTwoFactorSetup = async () => {
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      const setup = await setupTwoFactor();
      setTwoFactorSetupData(setup);
      setTwoFactorCodeInput('');
    } catch (err: any) {
      setTwoFactorError(
        err?.message ||
          (isDe ? '2FA-Setup konnte nicht gestartet werden.' : 'Failed to start 2FA setup.')
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleConfirmEnableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (twoFactorCodeInput.trim().length !== 6) {
      setTwoFactorError(
        isDe
          ? 'Bitte gib den 6-stelligen Code aus deiner Authenticator-App ein.'
          : 'Please enter the 6-digit code from your Authenticator app.'
      );
      return;
    }
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      await enableTwoFactor(twoFactorCodeInput);
      setTwoFactorEnabled(true);
      setRemainingBackupCodes(twoFactorSetupData?.backupCodes.length || 8);
      setTwoFactorSetupData(null);
      setTwoFactorCodeInput('');
      onNotify(
        isDe
          ? 'Zwei-Faktor-Authentifizierung aktiviert'
          : 'Two-Factor Authentication enabled',
        'success'
      );
    } catch (err: any) {
      setTwoFactorError(
        isDe
          ? 'Code ungültig. Bitte überprüfe die Uhrzeit deines Geräts und versuche es erneut.'
          : err?.message || 'Invalid verification code.'
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisableTwoFactor = async () => {
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      await disableTwoFactor();
      setTwoFactorEnabled(false);
      setTwoFactorSetupData(null);
      setRemainingBackupCodes(0);
      onNotify(
        isDe ? 'Zwei-Faktor-Schutz deaktiviert' : 'Two-Factor Authentication disabled',
        'info'
      );
    } catch (err: any) {
      setTwoFactorError(err?.message || 'Error');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleExportDownload = () => {
    try {
      const jsonStr = onExportLibrary();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `moviejournal-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify(
        isDe ? 'Backup erfolgreich gespeichert' : 'Backup exported successfully',
        'success'
      );
    } catch {
      onNotify(isDe ? 'Backup fehlgeschlagen' : 'Backup export failed', 'info');
    }
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const res = onImportLibrary(content);
      if (res.ok) {
        onNotify(
          isDe
            ? `Backup wiederhergestellt (${res.count} Einträge)`
            : `Restored backup (${res.count} items)`,
          'success'
        );
      } else {
        onNotify(
          res.error || (isDe ? 'Ungültige Backup-Datei' : 'Invalid backup file'),
          'info'
        );
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const currentLangObj = LANGUAGES.find((l) => l.code === currentLanguage);
  const currentLangLabel = currentLangObj ? currentLangObj.name : currentLanguage;

  const currentRegionObj = REGIONS.find((r) => r.code === currentRegion);
  const currentRegionLabel = currentRegionObj
    ? `${currentRegionObj.flag} ${isDe ? currentRegionObj.nameDe : currentRegionObj.nameEn}`
    : currentRegion;

  const activeProviderObjects = availableProviders.filter((p) =>
    userProviders.includes(p.provider_id)
  );

  const filteredProviders = availableProviders.filter((p) =>
    p.provider_name.toLowerCase().includes(providerSearch.trim().toLowerCase())
  );

  return (
    <div
      style={{
        paddingTop: 'max(1.5rem, calc(env(safe-area-inset-top, 0px) + 1rem))',
      }}
      className="min-h-screen bg-transparent sm:pt-10 pb-36 px-[var(--fluid-page-px)] max-w-2xl mx-auto animate-fade-in select-none"
    >
      {/* Native Large Title Header */}
      <div className="mb-6">
        <h1 className="text-[clamp(1.75rem,5vw,2.5rem)] font-bold tracking-tight text-white leading-tight">
          {isDe ? 'Einstellungen' : 'Settings'}
        </h1>
      </div>

      <div className="space-y-8">
        {/* 1. ACCOUNT PROFILE ROW */}
        <section className="pb-6 border-b border-white/[0.08]">
          <div className="flex items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              {currentUser?.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'Profil'}
                  className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-white/[0.08] text-white flex items-center justify-center font-bold text-xl shrink-0">
                  {(
                    currentUser?.displayName ||
                    currentUser?.email ||
                    'M'
                  )
                    .charAt(0)
                    .toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[clamp(1.05rem,2.5vw,1.15rem)] font-semibold text-white truncate">
                    {currentUser?.displayName ||
                      currentUser?.email?.split('@')[0] ||
                      (isDe ? 'Gast-Profil' : 'Guest Profile')}
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  {currentUser?.email ||
                    (isDe
                      ? 'Cloud-Sync & persönliche Mediathek'
                      : 'Cloud Sync & Personal Library')}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[11px] font-medium text-zinc-400">
                  {isCloudSynced && (
                    <span className="text-emerald-400">
                      {isDe ? 'Cloud Synchronisiert' : 'Cloud Synced'}
                    </span>
                  )}
                  {twoFactorEnabled && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400">2FA Aktiv</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {currentUser ? (
              <button
                type="button"
                onClick={async () => {
                  await logoutUser();
                  onNotify(isDe ? 'Abgemeldet' : 'Signed out', 'info');
                }}
                className="px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-red-500/20 text-zinc-300 hover:text-red-300 text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 active:scale-95"
              >
                <LogOut size={14} />
                <span>{isDe ? 'Abmelden' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold transition-transform shrink-0 flex items-center gap-1.5 active:scale-95"
              >
                <UserIcon size={14} />
                <span>{isDe ? 'Anmelden' : 'Sign In'}</span>
              </button>
            )}
          </div>

          {currentUser && (
            <div className="mt-5 divide-y divide-white/[0.08] border-y border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('mj:force-library-sync'));
                  onNotify(
                    isDe
                      ? 'Watchlist & Fortschritt werden über alle Geräte synchronisiert…'
                      : 'Syncing Watchlist & progress across all devices…',
                    'success'
                  );
                }}
                className="w-full py-3.5 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <RefreshCw size={18} className="text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                      {isDe
                        ? 'Konto-Watchlist jetzt synchronisieren'
                        : 'Sync Account Watchlist Now'}
                    </div>
                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                      {isDe
                        ? 'Echtzeit-Abgleich für alle angemeldeten Geräte (E-Mail & Google)'
                        : 'Real-time sync across all signed-in devices'}
                    </div>
                  </div>
                </div>
                <span className="text-xs text-zinc-400 font-medium shrink-0">
                  {isDe ? 'Abgleichen' : 'Sync'}
                </span>
              </button>
            </div>
          )}
        </section>

        {/* 2. KONTO-SICHERHEIT (2FA) */}
        {currentUser && (
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
              {isDe ? 'Konto-Sicherheit' : 'Account Security'}
            </h3>

            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {/* Zwei-Faktor-Authentifizierung (2FA) */}
              <button
                type="button"
                onClick={() => {
                  setTwoFactorError(null);
                  setTwoFactorSetupData(null);
                  setActiveSheet('twoFactor');
                  refreshSecurityInfo();
                }}
                className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Shield size={18} className="text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                      {isDe
                        ? 'Zwei-Faktor-Authentifizierung (2FA)'
                        : 'Two-Factor Authentication (2FA)'}
                    </div>
                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                      {isDe
                        ? 'Optional für Apple, Google & E-Mail-Login'
                        : 'Optional for Apple, Google & Email sign-in'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[clamp(0.85rem,2vw,0.925rem)] font-medium ${
                      twoFactorEnabled ? 'text-emerald-400' : 'text-zinc-400'
                    }`}
                  >
                    {twoFactorEnabled
                      ? isDe
                        ? 'Aktiv'
                        : 'Enabled'
                      : isDe
                      ? 'Aus'
                      : 'Off'}
                  </span>
                  <ChevronRight size={16} className="text-zinc-600" />
                </div>
              </button>
            </div>
          </section>
        )}

        {/* 3. STREAMING & KATALOG */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            {isDe ? 'Streaming & Katalog' : 'Streaming & Catalogue'}
          </h3>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {/* Row 1: Meine Streaming-Dienste */}
            <button
              type="button"
              onClick={() => {
                setProviderSearch('');
                setActiveSheet('providers');
              }}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Tv size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Meine Streaming-Dienste' : 'Streaming Subscriptions'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeProviderObjects.length > 0 && (
                  <div className="flex items-center -space-x-1.5 mr-0.5">
                    {activeProviderObjects.slice(0, 4).map((p) => (
                      <div
                        key={p.provider_id}
                        className="w-5 h-5 rounded-full overflow-hidden ring-1 ring-black bg-zinc-800"
                      >
                        <SafeImage
                          src={tmdb.getImageUrl(p.logo_path, 'w200')}
                          fallbackTitle={p.provider_name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
                <span className="text-[clamp(0.85rem,2vw,0.925rem)] text-zinc-400">
                  {userProviders.length > 0
                    ? isDe
                      ? `${userProviders.length} aktiv`
                      : `${userProviders.length} active`
                    : isDe
                    ? 'Keine'
                    : 'None'}
                </span>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </button>

            {/* Row 2: Streaming-Region */}
            <button
              type="button"
              onClick={() => setActiveSheet('region')}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <MapPin size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Streaming-Region' : 'Streaming Region'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[clamp(0.85rem,2vw,0.925rem)] text-zinc-400">
                  {currentRegionLabel}
                </span>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </button>

            {/* Row 3: App-Sprache */}
            <button
              type="button"
              onClick={() => setActiveSheet('language')}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Globe size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Sprache' : 'Language'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[clamp(0.85rem,2vw,0.925rem)] text-zinc-400">
                  {currentLangLabel}
                </span>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </button>
          </div>
        </section>

        {/* 4A. WIEDERGABE & DATENVERBRAUCH (Trailer-Autoplay, Datensparmodus, FSK 18+) */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            {isDe ? 'Wiedergabe & Datenverbrauch' : 'Playback & Data Usage'}
          </h3>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {/* Toggle 1: Trailer-Autoplay */}
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Play size={18} className="text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                    {isDe ? 'Trailer automatisch abspielen' : 'Autoplay Trailers'}
                  </div>
                  <div className="text-xs text-zinc-500 truncate mt-0.5">
                    {isDe
                      ? 'Vorschau-Videos in der Detailansicht automatisch starten'
                      : 'Automatically play video previews in detail views'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoplay}
                onClick={() => {
                  haptics.selection();
                  setAutoplay(!autoplay);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${
                  autoplay ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                    autoplay ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Toggle 2: Datensparmodus & 4G-Optimierung */}
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Wifi size={18} className="text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                    {isDe ? 'Datensparmodus (4G & Akku)' : 'Data Saver (4G & Battery)'}
                  </div>
                  <div className="text-xs text-zinc-500 truncate mt-0.5">
                    {isDe
                      ? 'Kompaktere Bilder (w300) & reduzierte Hintergrund-Effekte'
                      : 'Compact images (w300) & reduced background blur'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dataSaver}
                onClick={() => {
                  haptics.selection();
                  setDataSaver(!dataSaver);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${
                  dataSaver ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                    dataSaver ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Toggle 3: FSK 18+ Inhalte */}
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Zap size={18} className="text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                    {isDe ? 'Erwachseneninhalte (18+)' : 'Adult Content (18+)'}
                  </div>
                  <div className="text-xs text-zinc-500 truncate mt-0.5">
                    {isDe
                      ? 'Unzensierte FSK-18-Titel in den Suchergebnissen einschließen'
                      : 'Include 18+ rated titles in search results'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeAdult}
                onClick={() => {
                  haptics.selection();
                  setIncludeAdult(!includeAdult);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${
                  includeAdult ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                    includeAdult ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* 4. ERSCHEINUNGSBILD */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            {isDe ? 'Erscheinungsbild' : 'Appearance'}
          </h3>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            <div className="py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Palette size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Akzentfarbe' : 'Accent Color'}
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {THEMES.map((t) => {
                  const active = currentTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-label={isDe ? t.nameDe : t.nameEn}
                      onClick={() => {
                        haptics.selection();
                        setTheme(t.id);
                      }}
                      style={{ backgroundColor: t.swatch }}
                      className={`w-6 h-6 rounded-full transition-transform flex items-center justify-center ${
                        active
                          ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-black'
                          : 'opacity-70 hover:opacity-100 active:scale-95'
                      }`}
                    >
                      {active && <Check size={12} strokeWidth={3.5} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* In-App PWA / Home-Screen Installation Row */}
            {!isStandaloneApp && (deferredInstallPrompt || isIosDevice) && (
              <button
                type="button"
                onClick={async () => {
                  haptics.light();
                  if (deferredInstallPrompt) {
                    await deferredInstallPrompt.prompt();
                    const choice = await deferredInstallPrompt.userChoice;
                    if (choice.outcome === 'accepted') {
                      setIsStandaloneApp(true);
                      setDeferredInstallPrompt(null);
                      onNotify(
                        isDe ? 'App wird installiert…' : 'Installing app…',
                        'success'
                      );
                    }
                  } else {
                    setActiveSheet('iosInstall');
                  }
                }}
                className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Download size={18} className="text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                      {isDe
                        ? 'Als App auf Home-Bildschirm installieren'
                        : 'Install App to Home Screen'}
                    </div>
                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                      {isDe
                        ? 'Vollbild-App ohne Browser-Leiste für iPhone, Android & Mac'
                        : 'Full-screen app experience for iPhone, Android & Mac'}
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} className="text-zinc-600 shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* 4B. SOZIALES PROFIL & WECHSEL-IMPORTER */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            {isDe ? 'Freunde & Wechsel-Import' : 'Friends & Library Migration'}
          </h3>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {onOpenFriends && (
              <button
                type="button"
                onClick={onOpenFriends}
                className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Users size={18} className="text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                      {isDe ? 'Öffentliches @handle & Freunde' : 'Public @handle & Friends'}
                    </div>
                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                      {myProfile?.handle
                        ? `@${myProfile.handle}`
                        : isDe
                        ? 'Handle festlegen, Freunde finden & Empfehlungen senden'
                        : 'Set your handle, add friends & send recommendations'}
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} className="text-zinc-600 shrink-0" />
              </button>
            )}

            {onMergeImportedLibrary && (
              <button
                type="button"
                onClick={() => setIsUniversalImportOpen(true)}
                className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Upload size={18} className="text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                      {isDe
                        ? 'Von Letterboxd, IMDb & Netflix importieren'
                        : 'Import from Letterboxd, IMDb & Netflix'}
                    </div>
                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                      {isDe
                        ? 'CSV- & JSON-Import direkt mit TMDB-Abgleich'
                        : 'CSV & JSON migration with automatic TMDB matching'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-zinc-500 font-mono">.csv/.json</span>
                  <ChevronRight size={16} className="text-zinc-600" />
                </div>
              </button>
            )}
          </div>
        </section>

        {/* 5. DATEN, RECHTLICHES & MEDIATHEK */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            {isDe ? 'Daten, Datenschutz & Mediathek' : 'Data, Privacy & Library'}
          </h3>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            <button
              type="button"
              onClick={handleExportDownload}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Download size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Backup exportieren' : 'Export Backup'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-zinc-500 font-mono">.json</span>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Upload size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe ? 'Backup wiederherstellen' : 'Restore Backup'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-zinc-500 font-mono">.json</span>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFileChange}
              className="hidden"
            />

            {/* Privacy Policy, Terms & TMDB Attribution Sheet Trigger */}
            <button
              type="button"
              onClick={() => setActiveSheet('legal')}
              className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Info size={18} className="text-zinc-400 shrink-0" />
                <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-white truncate">
                  {isDe
                    ? 'Datenschutz, Nutzungsbedingungen & Lizenzen'
                    : 'Privacy Policy, Terms & Licenses'}
                </span>
              </div>
              <ChevronRight size={16} className="text-zinc-600 shrink-0" />
            </button>

            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Trash2 size={18} className="text-red-400 shrink-0" />
                  <span className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-red-400 truncate">
                    {isDe ? 'Mediathek zurücksetzen' : 'Reset Library'}
                  </span>
                </div>
                <ChevronRight size={16} className="text-zinc-600 shrink-0" />
              </button>
            ) : (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                <span className="text-xs font-medium text-red-300">
                  {isDe
                    ? 'Watchlist und gesehene Episoden wirklich löschen?'
                    : 'Really clear your Watchlist and watched progress?'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 text-white text-xs font-semibold hover:bg-white/15"
                  >
                    {isDe ? 'Abbrechen' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetLibrary();
                      setConfirmingReset(false);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600"
                  >
                    {isDe ? 'Endgültig löschen' : 'Delete All'}
                  </button>
                </div>
              </div>
            )}

            {/* Apple App Store Guideline 5.1.1(v) In-App Account & Cloud Data Deletion */}
            {currentUser && (
              !confirmingAccountDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingAccountDelete(true)}
                  className="w-full py-4 flex items-center justify-between gap-3 hover:opacity-80 active:opacity-60 transition-opacity text-left"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Trash2 size={18} className="text-red-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[clamp(0.925rem,2.2vw,1rem)] font-medium text-red-400 truncate">
                        {isDe
                          ? 'Konto & Cloud-Daten endgültig löschen'
                          : 'Permanently Delete Account & Cloud Data'}
                      </div>
                      <div className="text-xs text-zinc-500 truncate mt-0.5">
                        {isDe
                          ? 'Löscht dein Konto und alle Cloud-Backups unwiderruflich (DSGVO)'
                          : 'Permanently erases your account and all cloud backups'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-zinc-600 shrink-0" />
                </button>
              ) : (
                <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                  <span className="text-xs font-medium text-red-300">
                    {isDe
                      ? 'Konto & alle Cloud-Daten unwiderruflich löschen?'
                      : 'Permanently delete your account and all cloud data?'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => setConfirmingAccountDelete(false)}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 text-white text-xs font-semibold hover:bg-white/15"
                    >
                      {isDe ? 'Abbrechen' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={async () => {
                        setDeletingAccount(true);
                        try {
                          onResetLibrary();
                          await deleteUserAccountAndCloudData();
                          setConfirmingAccountDelete(false);
                          onNotify(
                            isDe
                              ? 'Konto und Cloud-Daten wurden vollständig gelöscht'
                              : 'Account and cloud data permanently deleted',
                            'info'
                          );
                        } catch (err: any) {
                          onNotify(
                            err?.message ||
                              (isDe
                                ? 'Konto-Löschung fehlgeschlagen'
                                : 'Account deletion failed'),
                            'info'
                          );
                        } finally {
                          setDeletingAccount(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-50"
                    >
                      {deletingAccount
                        ? isDe
                          ? 'Lösche…'
                          : 'Deleting…'
                        : isDe
                        ? 'Konto löschen'
                        : 'Delete Account'}
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </section>

        {/* Official TMDB & Streaming Availability Attribution Footer (LEG-01) */}
        <footer className="pt-4 pb-2 flex flex-col items-center text-center gap-2 opacity-85">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#0d253f] border border-[#01b4e4]/40">
            <span className="text-[11px] font-black tracking-widest bg-gradient-to-r from-[#90cea1] to-[#01b4e4] bg-clip-text text-transparent">
              TMDB
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 max-w-md leading-relaxed">
            This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming-Verfügbarkeitsdaten bereitgestellt von JustWatch via TMDB. MovieJournal ist ein Entdeckungs- und Tracking-Dienst und kein eigener Streaming-Anbieter.
          </p>
        </footer>
      </div>

      {/* --- NATIVE iOS BOTTOM SHEETS --- */}
      {activeSheet && (
        <div
          className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-[#1C1C1E] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 max-h-[85dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grabber Handle */}
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4 sm:hidden shrink-0" />

            {/* Sheet: Two-Factor Authentication (2FA) */}
            {activeSheet === 'twoFactor' && (
              <div className="overflow-y-auto no-scrollbar ios-touch-rail space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-white">
                      <Shield size={20} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">
                        {isDe ? 'Zwei-Faktor-Schutz (2FA)' : 'Two-Factor Protection'}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {isDe
                          ? 'Schützt Apple-, Google- & E-Mail-Anmeldungen'
                          : 'Protects Apple, Google & Email logins'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>

                {twoFactorEnabled ? (
                  <div className="space-y-4 pt-2">
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-emerald-300">
                          {isDe ? '2FA ist aktiv' : '2FA is Active'}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {isDe
                            ? `Verbleibende Notfall-Backup-Codes: ${remainingBackupCodes}`
                            : `Remaining emergency backup codes: ${remainingBackupCodes}`}
                        </div>
                      </div>
                      <Check size={20} className="text-emerald-400 shrink-0" />
                    </div>

                    <button
                      type="button"
                      disabled={twoFactorBusy}
                      onClick={handleDisableTwoFactor}
                      className="w-full py-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-bold text-sm transition-colors"
                    >
                      {twoFactorBusy
                        ? isDe
                          ? 'Deaktiviere...'
                          : 'Disabling...'
                        : isDe
                        ? 'Zwei-Faktor-Authentifizierung deaktivieren'
                        : 'Disable Two-Factor Authentication'}
                    </button>
                  </div>
                ) : !twoFactorSetupData ? (
                  <div className="space-y-4 pt-2">
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {isDe
                        ? 'Verknüpfe dein Konto mit Apple Passwörter, Google Authenticator oder 1Password. Nach der Aktivierung wird beim Login auf neuen Geräten zusätzlich dein 6-stelliger Sicherheitscode abgefragt.'
                        : 'Link your account with Apple Passwords, Google Authenticator, or 1Password. Once enabled, new devices will require your 6-digit security code.'}
                    </p>

                    <button
                      type="button"
                      disabled={twoFactorBusy}
                      onClick={handleStartTwoFactorSetup}
                      className="w-full py-3.5 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors"
                    >
                      {twoFactorBusy
                        ? isDe
                          ? 'Erzeuge Sicherheitsschlüssel...'
                          : 'Generating security key...'
                        : isDe
                        ? 'Jetzt 2FA einrichten'
                        : 'Set Up 2FA Now'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleConfirmEnableTwoFactor} className="space-y-4 pt-1">
                    {/* Step 1: QR Code & Manual Secret */}
                    <div className="p-4 rounded-2xl bg-black/50 border border-white/10 flex flex-col items-center text-center space-y-3">
                      <p className="text-xs text-zinc-300 font-medium">
                        {isDe
                          ? '1. Scanne diesen QR-Code mit deiner Authenticator-App oder kopiere den Setup-Schlüssel:'
                          : '1. Scan this QR code in your Authenticator app or copy the setup key:'}
                      </p>

                      {twoFactorSetupData.qrCodeSvg && (
                        <div
                          className="w-40 h-40 p-2 rounded-2xl bg-zinc-900 border border-white/15 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                          dangerouslySetInnerHTML={{ __html: twoFactorSetupData.qrCodeSvg }}
                        />
                      )}

                      <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10">
                        <code className="text-xs font-mono text-white truncate select-all">
                          {twoFactorSetupData.secret}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(twoFactorSetupData.secret);
                            onNotify(
                              isDe ? 'Setup-Schlüssel kopiert' : 'Setup key copied',
                              'info'
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 shrink-0"
                        >
                          <Copy size={12} />
                          <span>{isDe ? 'Kopieren' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Step 2: 8 Single-Use Backup Codes */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">
                          {isDe ? '2. Deine 8 Notfall-Backup-Codes' : '2. Your 8 Backup Codes'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              twoFactorSetupData.backupCodes.join('\n')
                            );
                            onNotify(
                              isDe ? 'Backup-Codes kopiert' : 'Backup codes copied',
                              'info'
                            );
                          }}
                          className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
                        >
                          <Copy size={12} />
                          <span>{isDe ? 'Alle kopieren' : 'Copy All'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-zinc-300">
                        {twoFactorSetupData.backupCodes.map((bc) => (
                          <div
                            key={bc}
                            className="px-2.5 py-1 rounded-lg bg-white/[0.04] text-center select-all"
                          >
                            {bc}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Step 3: Verify 6-Digit Code */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-zinc-300">
                        {isDe
                          ? '3. 6-stelligen Code zur Bestätigung eingeben:'
                          : '3. Enter 6-digit code to confirm:'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={twoFactorCodeInput}
                        onChange={(e) =>
                          setTwoFactorCodeInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                        }
                        placeholder="000000"
                        className="w-full text-center font-mono tabular-nums tracking-[0.3em] text-lg font-bold py-3 px-4 rounded-xl bg-black/50 border border-white/20 focus:border-white text-white outline-none select-text"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={twoFactorBusy || twoFactorCodeInput.length !== 6}
                      className="w-full py-3.5 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors disabled:opacity-45"
                    >
                      {twoFactorBusy
                        ? isDe
                          ? 'Aktiviere 2FA...'
                          : 'Enabling 2FA...'
                        : isDe
                        ? '2FA verbindlich aktivieren'
                        : 'Confirm & Enable 2FA'}
                    </button>
                  </form>
                )}

                {twoFactorError && (
                  <p className="text-xs font-semibold text-red-300 text-center">
                    {twoFactorError}
                  </p>
                )}
              </div>
            )}

            {/* Sheet: Streaming Subscriptions */}
            {activeSheet === 'providers' && (
              <>
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <div>
                    <h3 className="text-lg font-bold text-white">
                      {isDe ? 'Streaming-Dienste' : 'Streaming Services'}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {isDe
                        ? `Wähle deine aktiven Abos (${currentRegion})`
                        : `Select your active subscriptions (${currentRegion})`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="relative mb-3 shrink-0">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={providerSearch}
                    onChange={(e) => setProviderSearch(e.target.value)}
                    placeholder={isDe ? 'Dienst suchen...' : 'Search service...'}
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/25"
                  />
                </div>

                <div className="overflow-y-auto no-scrollbar ios-touch-rail divide-y divide-white/[0.06] rounded-2xl bg-black/30 border border-white/[0.06] flex-1">
                  {filteredProviders.map((p) => {
                    const selected = userProviders.includes(p.provider_id);
                    return (
                      <button
                        key={p.provider_id}
                        type="button"
                        onClick={() => toggleProvider(p.provider_id)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] active:bg-white/[0.08] transition-colors text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl overflow-hidden bg-zinc-800 shrink-0 border border-white/10">
                            <SafeImage
                              src={tmdb.getImageUrl(p.logo_path, 'w200')}
                              fallbackTitle={p.provider_name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-sm font-medium text-white truncate">
                            {p.provider_name}
                          </span>
                        </div>

                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                            selected
                              ? 'bg-accent text-white'
                              : 'border border-white/20 text-transparent'
                          }`}
                        >
                          <Check size={13} strokeWidth={3} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="mt-4 w-full py-3 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors shrink-0"
                >
                  {isDe ? 'Fertig' : 'Done'}
                </button>
              </>
            )}

            {/* Sheet: Region Picker */}
            {activeSheet === 'region' && (
              <>
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <h3 className="text-lg font-bold text-white">
                    {isDe ? 'Streaming-Region' : 'Streaming Region'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="overflow-y-auto no-scrollbar ios-touch-rail divide-y divide-white/[0.06] rounded-2xl bg-black/30 border border-white/[0.06]">
                  {REGIONS.map((reg) => {
                    const active = currentRegion === reg.code;
                    return (
                      <button
                        key={reg.code}
                        type="button"
                        onClick={() => {
                          setRegion(reg.code);
                          setActiveSheet(null);
                          onNotify(
                            isDe
                              ? `Region auf ${reg.nameDe} geändert`
                              : `Region set to ${reg.nameEn}`,
                            'success'
                          );
                        }}
                        className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/[0.04] active:bg-white/[0.08] transition-colors text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{reg.flag}</span>
                          <span className="text-sm font-medium text-white">
                            {isDe ? reg.nameDe : reg.nameEn}
                          </span>
                        </div>
                        {active && <Check size={17} strokeWidth={3} className="text-accent" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Sheet: Language Picker */}
            {activeSheet === 'language' && (
              <>
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <h3 className="text-lg font-bold text-white">
                    {isDe ? 'Sprache' : 'Language'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="overflow-y-auto no-scrollbar ios-touch-rail divide-y divide-white/[0.06] rounded-2xl bg-black/30 border border-white/[0.06]">
                  {LANGUAGES.map((l) => {
                    const active = currentLanguage === l.code;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => {
                          setLanguage(l.code);
                          setActiveSheet(null);
                          onNotify(
                            l.code.startsWith('de')
                              ? 'Sprache auf Deutsch gestellt'
                              : `Language set to ${l.name}`,
                            'success'
                          );
                        }}
                        className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/[0.04] active:bg-white/[0.08] transition-colors text-left"
                      >
                        <div>
                          <div className="text-sm font-medium text-white">{l.name}</div>
                          <div className="text-xs text-zinc-500">{l.subtitle}</div>
                        </div>
                        {active && <Check size={17} strokeWidth={3} className="text-accent" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Sheet: iOS Safari Home-Screen Installation Guide */}
            {activeSheet === 'iosInstall' && (
              <div className="overflow-y-auto no-scrollbar ios-touch-rail space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">
                    {isDe ? 'Auf iPhone / iPad installieren' : 'Install on iPhone / iPad'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-3 text-xs text-zinc-300 leading-relaxed">
                  <p>
                    {isDe
                      ? 'So installierst du MovieJournal als Vollbild-App auf deinem iPhone:'
                      : 'How to install MovieJournal as a full-screen app on your iPhone:'}
                  </p>
                  <ol className="list-decimal list-inside space-y-2 text-white font-medium">
                    <li>
                      {isDe
                        ? 'Tippe unten in Safari auf das Teilen-Symbol (Quadrat mit Pfeil nach oben).'
                        : 'Tap the Share button in the Safari toolbar.'}
                    </li>
                    <li>
                      {isDe
                        ? 'Scrolle nach unten und wähle „Zum Home-Bildschirm“.'
                        : 'Scroll down and tap "Add to Home Screen".'}
                    </li>
                    <li>
                      {isDe
                        ? 'Bestätige oben rechts mit „Hinzufügen“.'
                        : 'Tap "Add" in the top-right corner.'}
                    </li>
                  </ol>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="w-full py-3 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors"
                >
                  {isDe ? 'Verstanden' : 'Got It'}
                </button>
              </div>
            )}

            {/* Sheet: Privacy Policy, Terms of Use & TMDB Attribution (App Store Compliance) */}
            {activeSheet === 'legal' && (
              <div className="overflow-y-auto no-scrollbar ios-touch-rail space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">
                    {isDe
                      ? 'Datenschutz & Nutzungsbedingungen'
                      : 'Privacy Policy & Terms of Use'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-8 h-8 rounded-full bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-3 text-xs text-zinc-300 leading-relaxed">
                  <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5">
                    <div className="font-bold text-white">
                      {isDe ? '1. Datenschutz (DSGVO / GDPR)' : '1. Data Privacy (GDPR)'}
                    </div>
                    <p>
                      {isDe
                        ? 'MovieJournal speichert deine Watchlist, gesehenen Episoden und Streaming-Präferenzen standardmäßig lokal auf deinem Gerät. Wenn du dich optional mit deinem Konto anmeldest, werden ausschließlich deine Kontodaten (UID, Name, E-Mail) sowie deine persönliche Watchlist und dein Serien-Fortschritt verschlüsselt über Google Firebase (Region europe-west2) synchronisiert. Es findet kein Werbe-Tracking und keine Weitergabe an Dritte statt.'
                        : 'MovieJournal stores your watchlist, episode progress, and streaming preferences locally on your device by default. When you optionally sign in, only your account identifier and library progress are synchronized via Google Firebase. We never sell data or use advertising trackers.'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5">
                    <div className="font-bold text-white">
                      {isDe
                        ? '2. Konto- & Datenlöschung (App Store Richtlinie 5.1.1)'
                        : '2. Account & Data Deletion'}
                    </div>
                    <p>
                      {isDe
                        ? 'Du kannst deine lokale Mediathek jederzeit zurücksetzen oder dein gesamtes Konto inklusive aller gespeicherten Cloud-Backups direkt in den Einstellungen unter „Konto & Cloud-Daten endgültig löschen“ unwiderruflich entfernen.'
                        : 'You can reset your local library or permanently delete your account and all cloud backups at any time directly inside Settings under "Permanently Delete Account & Cloud Data".'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5">
                    <div className="font-bold text-white">
                      {isDe ? '3. TMDB Datenquelle & Lizenzhinweis' : '3. TMDB Attribution'}
                    </div>
                    <p>
                      This product uses the TMDB API but is not endorsed or certified by TMDB.
                      Streaming availability data is provided via JustWatch / TMDB.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="w-full py-3 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-colors"
                >
                  {isDe ? 'Schließen' : 'Close'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {isUniversalImportOpen && onMergeImportedLibrary && (
        <UniversalImportModal
          tmdb={tmdb}
          language={currentLanguage}
          onClose={() => setIsUniversalImportOpen(false)}
          onMerge={onMergeImportedLibrary}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
