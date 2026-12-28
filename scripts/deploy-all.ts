import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeDeploymentEnv,
  formatGcloudEnvVarsArg,
  normalizeOrigin,
} from './deploy-config.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
}

interface FirebaseRc {
  projects?: { default?: string };
  targets?: Record<
    string,
    {
      hosting?: {
        storefront?: string[];
        admin?: string[];
      };
    }
  >;
}

interface HostingSite {
  name?: string;
  defaultUrl?: string;
}

function getArg(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : undefined;
}

const isCheckOnly = process.argv.includes('--check');
const region = getArg('region') || 'europe-west2';
const serviceName = getArg('service') || 'pink-store-eg-api';
const customStorefront = getArg('custom-storefront');
const customAdmin = getArg('custom-admin');
const ownerEmail = getArg('owner-email') || process.env.INITIAL_OWNER_EMAIL || '';

function runCapture(
  cmd: string,
  args: string[],
  opts?: { allowFail?: boolean; env?: NodeJS.ProcessEnv },
): { ok: boolean; stdout: string; stderr: string } {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf-8',
    env: opts?.env || process.env,
  });
  const stdout = (res.stdout || '').trim();
  const stderr = (res.stderr || '').trim();
  const ok = res.status === 0;
  if (!ok && !opts?.allowFail) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')}\n${stderr || stdout}`);
  }
  return { ok, stdout, stderr };
}

function runInherited(cmd: string, args: string[], env?: NodeJS.ProcessEnv): void {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: env || process.env,
  });
  if (res.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')}`);
  }
}

function readProjectConfig(): {
  projectId: string;
  databaseId: string;
  authDomain: string;
  storefrontSiteId: string;
  adminSiteId: string;
} {
  const appletCfgPath = path.join(ROOT, 'firebase-applet-config.json');
  const rcPath = path.join(ROOT, '.firebaserc');
  const appletCfg = JSON.parse(fs.readFileSync(appletCfgPath, 'utf-8')) as FirebaseAppletConfig;
  const rc = JSON.parse(fs.readFileSync(rcPath, 'utf-8')) as FirebaseRc;

  const projectId = appletCfg.projectId;
  const storefrontSiteId = rc.targets?.[projectId]?.hosting?.storefront?.[0];
  const adminSiteId = rc.targets?.[projectId]?.hosting?.admin?.[0];

  if (!projectId || !storefrontSiteId || !adminSiteId) {
    throw new Error(
      'Missing projectId or hosting target site IDs in firebase-applet-config.json / .firebaserc.',
    );
  }
  return {
    projectId,
    databaseId: appletCfg.firestoreDatabaseId,
    authDomain: appletCfg.authDomain,
    storefrontSiteId,
    adminSiteId,
  };
}

function listHostingSites(projectId: string): HostingSite[] {
  const res = runCapture('firebase', ['hosting:sites:list', '--project', projectId, '--json'], {
    allowFail: true,
  });
  if (!res.ok) {
    throw new Error(
      `Unable to list Firebase Hosting sites for ${projectId}.\n` +
        `Make sure you ran "firebase login" and enabled the Firebase Hosting API.\n` +
        (res.stderr || res.stdout),
    );
  }
  const parsed = JSON.parse(res.stdout) as { result?: { sites?: HostingSite[] } };
  return parsed.result?.sites || [];
}

function findSiteUrl(sites: HostingSite[], siteId: string): string | undefined {
  const match = sites.find((s) => s.name?.endsWith(`/sites/${siteId}`));
  return match?.defaultUrl ? normalizeOrigin(match.defaultUrl) : undefined;
}

function ensureHostingSite(projectId: string, siteId: string, sites: HostingSite[]): string {
  const existing = findSiteUrl(sites, siteId);
  if (existing) {
    console.log(`Hosting site exists: ${siteId} -> ${existing}`);
    return existing;
  }
  console.log(`Creating Firebase Hosting site: ${siteId} ...`);
  runInherited('firebase', ['hosting:sites:create', siteId, '--project', projectId]);
  const updated = listHostingSites(projectId);
  const created = findSiteUrl(updated, siteId);
  if (!created) {
    throw new Error(`Site "${siteId}" was created but its URL could not be read back from Firebase.`);
  }
  console.log(`Created site: ${siteId} -> ${created}`);
  return created;
}

function describeCloudRunUrl(projectId: string): string | undefined {
  const res = runCapture(
    'gcloud',
    [
      'run',
      'services',
      'describe',
      serviceName,
      '--project',
      projectId,
      '--region',
      region,
      '--format=value(status.url)',
    ],
    { allowFail: true },
  );
  if (!res.ok || !res.stdout) return undefined;
  return normalizeOrigin(res.stdout);
}

async function runCheck(): Promise<void> {
  const cfg = readProjectConfig();
  console.log('Pink Store EG — Deployment Pre-Flight Check');
  console.log('-------------------------------------------');
  console.log(`Firebase Project ID   : ${cfg.projectId}`);
  console.log(`Firestore Database ID : ${cfg.databaseId}`);
  console.log(`Auth Domain           : ${cfg.authDomain}`);
  console.log(`Storefront Target ID  : ${cfg.storefrontSiteId}`);
  console.log(`Admin Target ID       : ${cfg.adminSiteId}`);
  console.log(`Cloud Run Service     : ${serviceName} (${region})`);
  console.log('');

  const fbBin = runCapture('firebase', ['--version'], { allowFail: true });
  console.log(`firebase CLI          : ${fbBin.ok ? fbBin.stdout : 'NOT INSTALLED'}`);
  if (fbBin.ok) {
    const fbLogin = runCapture('firebase', ['login:list'], { allowFail: true });
    console.log(`firebase auth         : ${fbLogin.stdout || fbLogin.stderr || 'NOT SIGNED IN'}`);
  }

  const gcBin = runCapture('gcloud', ['--version'], { allowFail: true });
  console.log(`gcloud CLI            : ${gcBin.ok ? gcBin.stdout.split('\n')[0] : 'NOT INSTALLED'}`);
  if (gcBin.ok) {
    const gcAuth = runCapture(
      'gcloud',
      ['auth', 'list', '--filter=status:ACTIVE', '--format=value(account)'],
      { allowFail: true },
    );
    console.log(`gcloud auth           : ${gcAuth.ok && gcAuth.stdout ? gcAuth.stdout : 'NOT SIGNED IN'}`);
  }

  console.log('');
  console.log('When both CLIs are installed and signed in, run:');
  console.log('  npm run deploy:all');
}

async function runDeploy(): Promise<void> {
  const cfg = readProjectConfig();

  // Verify required CLIs are installed and signed in before making any changes.
  const fbAuth = runCapture('firebase', ['login:list'], { allowFail: true });
  if (!fbAuth.ok || /No authorized accounts/i.test(fbAuth.stdout + fbAuth.stderr)) {
    throw new Error('Firebase CLI is not signed in. Run "firebase login" first.');
  }

  const gcAuth = runCapture(
    'gcloud',
    ['auth', 'list', '--filter=status:ACTIVE', '--format=value(account)'],
    { allowFail: true },
  );
  if (!gcAuth.ok || !gcAuth.stdout) {
    throw new Error('Google Cloud CLI (gcloud) is not installed or signed in. Run "gcloud auth login" first.');
  }

  console.log(`Deploying Pink Store EG on project ${cfg.projectId} (region: ${region})...`);

  // Step 1: Ensure both Firebase Hosting sites exist and read back their real URLs.
  const existingSites = listHostingSites(cfg.projectId);
  const storefrontUrl = ensureHostingSite(cfg.projectId, cfg.storefrontSiteId, existingSites);
  const adminUrl = ensureHostingSite(cfg.projectId, cfg.adminSiteId, existingSites);

  const extraOrigins = [customStorefront, customAdmin].filter((v): v is string => Boolean(v));

  // Step 2: Deploy Express API backend (server.ts) to Cloud Run with real ALLOWED_ORIGINS.
  const provisionalEnv = computeDeploymentEnv({
    apiBaseUrl: 'https://pending.invalid',
    storefrontUrl,
    adminUrl,
    extraOrigins,
    initialOwnerEmail: ownerEmail,
  });

  const serverEnvVars: Record<string, string> = {
    NODE_ENV: 'production',
    ALLOWED_ORIGINS: provisionalEnv.ALLOWED_ORIGINS,
  };
  if (provisionalEnv.INITIAL_OWNER_EMAIL) {
    serverEnvVars.INITIAL_OWNER_EMAIL = provisionalEnv.INITIAL_OWNER_EMAIL;
  }

  console.log(`Deploying backend service "${serviceName}" to Cloud Run...`);
  runInherited('gcloud', [
    'run',
    'deploy',
    serviceName,
    '--source',
    '.',
    '--project',
    cfg.projectId,
    '--region',
    region,
    '--allow-unauthenticated',
    '--port',
    '8080',
    '--set-env-vars',
    formatGcloudEnvVarsArg(serverEnvVars),
  ]);

  const apiBaseUrl = describeCloudRunUrl(cfg.projectId);
  if (!apiBaseUrl) {
    throw new Error('Cloud Run deployment finished, but the service URL could not be retrieved.');
  }

  // Step 3: Compute final verified environment variables from REAL deployed URLs.
  const finalEnv = computeDeploymentEnv({
    apiBaseUrl,
    storefrontUrl,
    adminUrl,
    extraOrigins,
    initialOwnerEmail: ownerEmail,
  });

  // Save gitignored local production env file for reference / future rebuilds.
  const envFileLines = [
    '# Auto-generated by scripts/deploy-all.ts from real deployed URLs (gitignored).',
    `VITE_API_BASE_URL="${finalEnv.VITE_API_BASE_URL}"`,
    `ALLOWED_ORIGINS="${finalEnv.ALLOWED_ORIGINS}"`,
    ...(finalEnv.INITIAL_OWNER_EMAIL
      ? [`INITIAL_OWNER_EMAIL="${finalEnv.INITIAL_OWNER_EMAIL}"`]
      : []),
    '',
  ];
  fs.writeFileSync(path.join(ROOT, '.env.production.local'), envFileLines.join('\n'), 'utf-8');

  // Step 4: Build both standalone apps using the real Cloud Run API URL.
  const buildEnv: NodeJS.ProcessEnv = {
    ...process.env,
    VITE_API_BASE_URL: finalEnv.VITE_API_BASE_URL,
  };
  console.log(`Building storefront with VITE_API_BASE_URL=${finalEnv.VITE_API_BASE_URL} ...`);
  runInherited('npm', ['run', 'build:storefront'], buildEnv);
  console.log(`Building admin dashboard with VITE_API_BASE_URL=${finalEnv.VITE_API_BASE_URL} ...`);
  runInherited('npm', ['run', 'build:admin'], buildEnv);

  // Step 5: Deploy both separate Hosting sites + Firestore security rules.
  console.log('Deploying Hosting targets (storefront + admin) and Firestore rules...');
  runInherited('firebase', [
    'deploy',
    '--only',
    'hosting:storefront,hosting:admin,firestore:rules',
    '--project',
    cfg.projectId,
  ]);

  // Step 5b: Deploy fail-closed Storage rules if Firebase Storage is enabled on the project.
  const storageDeploy = runCapture(
    'firebase',
    ['deploy', '--only', 'storage', '--project', cfg.projectId],
    { allowFail: true },
  );
  if (storageDeploy.ok) {
    console.log('Deployed Firebase Storage rules (storage.rules).');
  } else {
    console.warn(
      'Skipped storage.rules deploy (enable Firebase Storage in Console first if using direct file uploads; HTTPS image URLs work immediately).',
    );
  }

  // Step 6: Verify live backend health endpoint.
  const healthRes = await fetch(`${finalEnv.VITE_API_BASE_URL}/api/health`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!healthRes.ok) {
    console.warn(`Warning: Backend health check returned HTTP ${healthRes.status}`);
  }

  console.log('\n======================================================');
  console.log('Pink Store EG — Deployment Complete (Real Live Values)');
  console.log('======================================================');
  console.log(`Storefront URL        : ${storefrontUrl}`);
  console.log(`Admin Dashboard URL   : ${adminUrl}`);
  console.log(`Backend API URL       : ${finalEnv.VITE_API_BASE_URL}`);
  console.log(`VITE_API_BASE_URL     : ${finalEnv.VITE_API_BASE_URL}`);
  console.log(`ALLOWED_ORIGINS       : ${finalEnv.ALLOWED_ORIGINS}`);
  console.log(`Health Check          : HTTP ${healthRes.status}`);
  console.log('Saved locally to      : .env.production.local (gitignored)');
  console.log('');
  console.log('Required Final Step — Firebase Console → Authentication → Settings → Authorized domains:');
  for (const domain of finalEnv.authorizedDomains) {
    console.log(`  + Add domain: ${domain}`);
  }
}

(isCheckOnly ? runCheck() : runDeploy()).catch((err: unknown) => {
  console.error('\nDeployment halted:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
