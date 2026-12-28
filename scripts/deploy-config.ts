/**
 * Pure helpers for deriving strict deployment environment variables
 * (VITE_API_BASE_URL, ALLOWED_ORIGINS, and Firebase Auth authorized domains)
 * from real deployed URLs. Rejects wildcards and invalid origins.
 */

export function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Origin URL must not be empty.');
  }
  if (trimmed === '*' || trimmed.includes('*')) {
    throw new Error(`Wildcard origins are not allowed: "${trimmed}"`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid origin URL: "${trimmed}"`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Origin must use http or https protocol: "${trimmed}"`);
  }
  return parsed.origin;
}

export function extractHostname(rawUrl: string): string {
  const origin = normalizeOrigin(rawUrl);
  return new URL(origin).hostname;
}

export function buildAllowedOrigins(urls: string[]): string {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const raw of urls) {
    if (!raw || !raw.trim()) continue;
    const origin = normalizeOrigin(raw);
    if (!seen.has(origin)) {
      seen.add(origin);
      ordered.push(origin);
    }
  }
  if (ordered.length === 0) {
    throw new Error('At least one valid storefront or admin origin is required.');
  }
  return ordered.join(',');
}

export function parseAllowedOriginsEnv(rawEnv: string | undefined): Set<string> {
  const allowed = new Set<string>();
  if (!rawEnv) return allowed;
  for (const part of rawEnv.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.includes('*')) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore malformed entries rather than throwing or loosening CORS.
    }
  }
  return allowed;
}

export interface DeploymentEnvInput {
  apiBaseUrl: string;
  storefrontUrl: string;
  adminUrl: string;
  extraOrigins?: string[];
  initialOwnerEmail?: string;
}

export interface ComputedDeploymentEnv {
  VITE_API_BASE_URL: string;
  ALLOWED_ORIGINS: string;
  authorizedDomains: string[];
  INITIAL_OWNER_EMAIL?: string;
}

export function computeDeploymentEnv(input: DeploymentEnvInput): ComputedDeploymentEnv {
  const apiBaseUrl = normalizeOrigin(input.apiBaseUrl);
  const storefrontOrigin = normalizeOrigin(input.storefrontUrl);
  const adminOrigin = normalizeOrigin(input.adminUrl);

  const originList = [storefrontOrigin, adminOrigin, ...(input.extraOrigins || [])];
  const allowedOrigins = buildAllowedOrigins(originList);

  const domainSet = new Set<string>();
  for (const origin of allowedOrigins.split(',')) {
    domainSet.add(extractHostname(origin));
  }

  const result: ComputedDeploymentEnv = {
    VITE_API_BASE_URL: apiBaseUrl,
    ALLOWED_ORIGINS: allowedOrigins,
    authorizedDomains: Array.from(domainSet),
  };

  const ownerEmail = (input.initialOwnerEmail || '').trim().toLowerCase();
  if (ownerEmail) {
    result.INITIAL_OWNER_EMAIL = ownerEmail;
  }

  return result;
}

export function formatGcloudEnvVarsArg(vars: Record<string, string>): string {
  const entries = Object.entries(vars).map(([k, v]) => `${k}=${v}`);
  return `^@^${entries.join('@')}`;
}
