/**
 * MovieJournal Automated Quality, Design & Security Guardian
 *
 * Verifies release-grade invariants before every merge / deployment:
 * 1. Zero Smart-TV / VIDAA UI dead-code regressions
 * 2. Editorial Obsidian Design System discipline (anti-slop checks on new views/components)
 * 3. Firestore Rules <-> firebase-blueprint.json schema alignment
 * 4. Vite production bundle size budgets (when dist/ is present)
 */

import fs from 'node:fs';
import path from 'node:path';

interface CheckResult {
  name: string;
  passed: boolean;
  details: string;
}

const ROOT = process.cwd();
const results: CheckResult[] = [];

function walkFiles(dir: string, exts: string[]): string[] {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) return [];
  const entries = fs.readdirSync(fullDir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
      continue;
    }
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(rel, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(rel);
    }
  }
  return out;
}

function record(name: string, passed: boolean, details: string) {
  results.push({ name, passed, details });
  const tag = passed ? '[PASS]' : '[FAIL]';
  console.log(`  ${tag} ${name} — ${details}`);
}

function runChecks() {
  console.log('================================================================================');
  console.log('MOVIEJOURNAL QUALITY, DESIGN & SECURITY GUARDIAN');
  console.log('================================================================================\n');

  const uiFiles = [
    'App.tsx',
    'index.css',
    ...walkFiles('views', ['.ts', '.tsx']),
    ...walkFiles('components', ['.ts', '.tsx']),
    ...walkFiles('context', ['.ts', '.tsx']),
  ];

  // 1. Smart-TV Removal Guard
  const forbiddenTvPatterns = [
    /TvTopBurgerNav/,
    /useSpatialNavigation/,
    /data-tv-mode/,
    /mj:tv-back/,
    /mj:toggle-tv-menu/,
    /mj:open-vidaa-guide/,
    /approveTvPairingSession/,
  ];
  const tvViolations: string[] = [];
  for (const file of uiFiles) {
    const content = fs.readFileSync(path.join(ROOT, file), 'utf-8');
    for (const pattern of forbiddenTvPatterns) {
      if (pattern.test(content)) {
        tvViolations.push(`${file} matched ${pattern}`);
      }
    }
  }
  record(
    'Zero Smart-TV UI Dead Code',
    tvViolations.length === 0,
    tvViolations.length === 0
      ? `Scanned ${uiFiles.length} UI files cleanly`
      : tvViolations.join('; ')
  );

  // 2. Editorial Obsidian Design Discipline (Anti-AI-Slop Check on Social & Growth UI)
  const editorialFiles = [
    'components/DesktopTopNav.tsx',
    'components/BottomNav.tsx',
    'components/RecommendModal.tsx',
    'components/UniversalImportModal.tsx',
    'components/KinoDnaModal.tsx',
    'components/AboHopperPanel.tsx',
    'views/FriendsView.tsx',
  ];
  const slopPatterns = [
    /from-purple-/,
    /from-fuchsia-/,
    /bg-gradient-to-.*purple/,
    /\bSparkles\b/,
    /KI-Empfehlung|AI-Powered/i,
  ];
  const slopViolations: string[] = [];
  for (const file of editorialFiles) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) {
      slopViolations.push(`Missing expected file: ${file}`);
      continue;
    }
    const content = fs.readFileSync(full, 'utf-8');
    for (const pattern of slopPatterns) {
      if (pattern.test(content)) {
        slopViolations.push(`${file} matched anti-slop pattern ${pattern}`);
      }
    }
  }
  record(
    'Editorial Obsidian Design Discipline',
    slopViolations.length === 0,
    slopViolations.length === 0
      ? `All ${editorialFiles.length} core social/growth modules adhere to obsidian restraint`
      : slopViolations.join('; ')
  );

  // 3. Firestore Rules <-> Blueprint Alignment
  const blueprintPath = path.join(ROOT, 'firebase-blueprint.json');
  const rulesPath = path.join(ROOT, 'firestore.rules');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));
  const rulesText = fs.readFileSync(rulesPath, 'utf-8');

  const requiredCollections = [
    'publicProfiles',
    'friendRequests',
    'friendships',
    'recommendations',
    'friendActivities',
    'matchSessions',
    'userLibraryVault',
    'userSecurityVault',
  ];
  const missingRules: string[] = [];
  for (const col of requiredCollections) {
    if (!rulesText.includes(`match /${col}/`)) {
      missingRules.push(`firestore.rules missing match /${col}/`);
    }
  }
  const blueprintKeys = Object.keys(blueprint.firestore || {});
  for (const col of requiredCollections.slice(0, 6)) {
    if (!blueprintKeys.some((k) => k.startsWith(`/${col}/`))) {
      missingRules.push(`firebase-blueprint.json missing /${col}/ schema`);
    }
  }
  record(
    'Firestore Rules & Blueprint Coverage',
    missingRules.length === 0,
    missingRules.length === 0
      ? `All ${requiredCollections.length} production collections covered & aligned`
      : missingRules.join('; ')
  );

  // 4. Bundle Size Budget Check (if dist/assets exists)
  const distAssets = path.join(ROOT, 'dist', 'assets');
  if (fs.existsSync(distAssets)) {
    const jsFiles = fs
      .readdirSync(distAssets)
      .filter((f) => f.endsWith('.js'))
      .map((f) => ({
        name: f,
        bytes: fs.statSync(path.join(distAssets, f)).size,
      }));
    const appChunks = jsFiles.filter((f) => !f.name.includes('-vendor-'));
    const vendorChunks = jsFiles.filter((f) => f.name.includes('-vendor-'));
    const largestApp = appChunks.sort((a, b) => b.bytes - a.bytes)[0];
    const largestVendor = vendorChunks.sort((a, b) => b.bytes - a.bytes)[0];
    const largestAppKb = largestApp ? Math.round(largestApp.bytes / 1024) : 0;
    const largestVendorKb = largestVendor ? Math.round(largestVendor.bytes / 1024) : 0;
    const withinBudget = largestAppKb <= 450 && largestVendorKb <= 1600;
    record(
      'Production JS Chunk Size Budget',
      withinBudget,
      `Largest app chunk ${largestApp?.name || 'n/a'} (${largestAppKb} KB <= 450 KB), vendor ${largestVendor?.name || 'n/a'} (${largestVendorKb} KB <= 1600 KB)`
    );
  } else {
    record('Production JS Chunk Size Budget', true, 'Skipped (dist/ not built yet)');
  }

  const failed = results.filter((r) => !r.passed);
  console.log('\n================================================================================');
  console.log(`GUARDIAN SUMMARY: ${results.length - failed.length}/${results.length} PASSED`);
  console.log('================================================================================');

  if (failed.length > 0) {
    process.exit(1);
  }
}

runChecks();
