<div align="center">

<img src="public/icon.svg" alt="MovieJournal Logo" width="84" height="84" />

# MovieJournal

**Deine persönliche Kino-, Serien-, Freunde- & Streaming-Zentrale.**  
Entwickelt für **Web & PWA** sowie **iPhone / iPad (Capacitor iOS)** im kompromisslosen Obsidian-Editorial-Design.

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](#architektur--tech-stack)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](#architektur--tech-stack)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](#architektur--tech-stack)
[![Firebase](https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?logo=firebase&logoColor=black)](#sicherheit--datenschutz-zero-trust)
[![Cloud Run](https://img.shields.io/badge/Google_Cloud_Run-Stateless_Backend-4285F4?logo=googlecloud&logoColor=white)](#deployment--produktion)
[![Tests](https://img.shields.io/badge/Readiness_Suite-17%2F17_Passed-10B981)](#qualitaetssicherung--cloud-guardian)

</div>

---

## Überblick

**MovieJournal** ist eine plattformübergreifende Entdeckungs-, Tracking- und Social-Cinema-Plattform für Filme und Serien. Sie kombiniert aktuelle Katalog- und regionale Streaming-Verfügbarkeitsdaten (**TMDB** & **JustWatch**) mit einer gehärteten **Firebase Firestore**-Infrastruktur für Echtzeit-Bibliothekssynchronisation, Freundeslisten, direkte Filmempfehlungen und gemeinsame Match-Abende.

Statt überladener Spielereien setzt MovieJournal auf **sofortige Reaktionszeit (<100 ms Optimistic-UI)**, **Obsidian-Editorial-Typografie** (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`) und eine **Zero-Trust-Sicherheitsarchitektur**.

---

## Screenshots & Ansichten

### 1. Startseite & Entdecken (Editorial Desktop & Mobile)
Großformatige Hero-Bühne, direkte Filterung nach deinen abonnierten Streaming-Diensten in der DACH-Region (Netflix, Apple TV+, Disney+, Prime Video, WOW, Paramount+, RTL+, Joyn+) und flüssige `SmartRow`-Karussells.

![MovieJournal Startseite & Entdecken](docs/screenshots/01-entdecken-cinema-home.svg)

---

### 2. Detailansicht, „Empfehlen“ & Staffel-/Episoden-Tracker (Zero Layout-Shift)
Regionale Streaming-Flatrate-Anzeige (via JustWatch), offizieller Trailer-Player, 1-Klick-Empfehlung an Freunde mit persönlicher Notiz, eigene Bewertung und präziser Episoden-Fortschritt ohne Layout-Sprünge (`CLS = 0`).

![MovieJournal Detailansicht & Episoden-Tracker](docs/screenshots/02-detail-staffel-episoden.svg)

---

### 3. Bibliothek, Abo-Hopper & Kino-DNA
Deine Sammlung wird über `/userLibraryVault/{uid}` mit Offline-Persistenz zwischen iPhone, iPad und Desktop synchronisiert. Direkt integriert: der **DACH Abo-Hopper** (berechnet das effizienteste Streaming-Abo für deine Merkliste) und der **9:16 Kino-DNA Story-Card Generator**.

![MovieJournal Bibliothek & Cloud-Sync](docs/screenshots/03-bibliothek-watchlist-sync.svg)

---

### 4. Release-Kalender & Episoden-Radar
Behalte kommende Kinostarts, Streaming-Premieren und neue Episoden deiner gemerkten Serien chronologisch im Blick.

![MovieJournal Release-Kalender](docs/screenshots/04-release-kalender.svg)

---

## Kernfunktionen

* **Freunde, Empfehlungen & Match-Abend (Firebase Firestore — kein Peer-to-Peer):**
  * Öffentliches `@handle`-Profil (`/publicProfiles/{uid}` ohne E-Mail oder private Daten).
  * Freundschaftsanfragen & gegenseitige Freundesliste (`/friendRequests`, `/friendships`).
  * Direkte Film- und Serien-Empfehlungen mit persönlicher Notiz aus jeder Detailansicht heraus (`/recommendations`).
  * Privates Freunde-Aktivitätsjournal (`/friendActivities`) und synchronisierter **Match-Abend** (`/matchSessions/{code}` mit 6-stelligem Raumcode und Live-Match-Erkennung).
* **Universal-Wechsel-Importer:** Importiere bestehende Listen per Drag-and-Drop aus **Letterboxd (CSV)**, **IMDb (CSV)**, **Netflix-Verlauf (CSV)**, **Trakt / TV Time (JSON)** oder MovieJournal-Backups mit automatischem TMDB-Abgleich.
* **Kino-DNA Story-Card (9:16 PNG):** Erzeugt lokal im Browser über HTML5 Canvas und einen SSRF-gesicherten `/api/poster-proxy` eine teilbare 1080×1920-Story-Grafik deiner Top-Genres, Kinozeit und Film-Archetypen.
* **DACH Abo-Hopper:** Analysiert deine offene Watchlist gegen regionale Flatrate-Anbieter (`DE`/`AT`/`CH`), berechnet Kosten pro Titel und zeigt monatliches Einsparpotenzial.
* **Optionale 2-Faktor-Authentifizierung (TOTP 2FA) & DSGVO-Kontrolle:** RFC-6238-Authenticator-Schutz, JSON-Export und vollständige Konto- & Cloud-Löschung direkt in den Einstellungen.

---

## Architektur & Tech-Stack

| Schicht | Technologie | Zweck & Besonderheiten |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript (Strict), Vite 6, Tailwind CSS | Code-Splitting nach Routen & Vendor-Chunks, 3-Zonen-Desktop-Topbar + 5-Tab-Mobile-BottomNav |
| **Mobile & PWA** | PWA (`manifest.json`, Service Worker) + Capacitor iOS | iOS Safe-Area-Support, Touch-Ziele ≥ 44 px, Haptik-Feedback, native Share-API |
| **Backend** | Node.js, Express (`server.ts`) auf Google Cloud Run | Zustandsloser TMDB- & SSRF-gesicherter Poster-Proxy, Singleflight-Coalescing, ETag & Gzip |
| **Datenbank & Auth** | Firebase Authentication & Cloud Firestore | `userLibraryVault`, Social-Collections (`publicProfiles`, `friendRequests`, `friendships`, `recommendations`, `friendActivities`, `matchSessions`) |

---

## Sicherheit & Datenschutz (Zero-Trust)

1. **Kryptografische JWT-Verifikation (Fail-Closed):** Jede geschützte Backend-Route prüft Firebase-ID-Tokens (`RS256`) gegen Googles öffentliche X.509-Zertifikate.
2. **AES-256-GCM Server-Tresor (`v2`):** TOTP-2FA-Schlüssel werden mit eigenem kryptografisch zufälligem 16-Byte-Salt pro Datensatz verschlüsselt.
3. **Gehärtete Firestore Security Rules:** Strikte Schema- & Eigentümerprüfung für alle Nutzer- und Social-Collections. Empfehlungen erfordern eine verifizierte gegenseitige Freundschaft; interne Server-Collections bleiben `allow read, write: if false`.
4. **SSRF-gesicherter Poster-Proxy:** `/api/poster-proxy` akzeptiert ausschließlich strenge TMDB-Bildpfade (`^/[A-Za-z0-9_-]{4,64}\.(jpg|jpeg|png|webp)$`) mit expliziter Domain-Bindung auf `image.tmdb.org`.

---

## Lokale Entwicklung & Einrichtung

```bash
npm install
npm run dev
```

Kopiere `.env.example` nach `.env` und hinterlege `TMDB_API_KEY`. Alle übrigen Werte (Firebase-Projekt, Cloud-Run-Origin, Owner-Prüfung und Ephemeral-Vault-Key) werden automatisch aus der Laufzeitumgebung geladen; für persistentes 2FA über Cloud-Run-Neustarts hinweg kann optional `VAULT_SECRET` (mind. 32 Zeichen) gesetzt werden. Die App startet unter `http://localhost:3000`.

---

## Qualitätssicherung & Cloud Guardian

MovieJournal enthält eine automatisierte Prüfpipeline für lokale Läufe und GitHub Actions (`.github/workflows/quality-and-design-guardian.yml`):

```bash
# 1. Strikte TypeScript-Typprüfung
npm run lint

# 2. Produktions-Build
npm run build

# 3. Design-, Security- & Bundle-Guardian
npx tsx scripts/qualityGuardian.ts

# 4. Automatisierte Readiness-, Social-, Importer- & Security-Test-Suite
MOVIEJOURNAL_TEST_MODE=1 npx tsx tests/productionReadiness.test.ts
```

### Automatisches Google Cloud / Gemini PR-Review aktivieren
Hinterlege in deinem GitHub-Repository unter **Settings → Secrets and variables → Actions** das Secret `GEMINI_API_KEY` (aus deinem Google Cloud Projekt). Bei jedem Pull Request prüft der Workflow dann automatisch TypeScript, Build, Tests, den lokalen Design-Guardian sowie den Code-Diff mit Gemini 2.5 Pro auf Design-Konsistenz, Performance und Sicherheit.

---

## Deployment & Produktion

### Web / Google Cloud Run
```bash
npm run build
NODE_ENV=production npm start
```

### iOS (Capacitor)
```bash
npm run build
npx cap sync ios
npx cap open ios
```

---

## Rechtliche Hinweise & Quellenangaben

* **TMDB-Attribution:** *This product uses the TMDB API but is not endorsed or certified by TMDB.*
* **Streaming-Verfügbarkeit:** Bereitgestellt über TMDB in Zusammenarbeit mit **[JustWatch](https://www.justwatch.com/)**.
* **Kein Streaming-Anbieter:** MovieJournal ist ein Entdeckungs-, Social- und Tracking-Werkzeug und hostet selbst keine geschützten Medieninhalte.
