/**
 * Builds an API URL against the Express validation server.
 * Leaves path relative (same-origin) when VITE_API_BASE_URL is unset,
 * and prefixes the hosted API origin when storefront/admin run on separate static domains.
 */
export function apiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}
