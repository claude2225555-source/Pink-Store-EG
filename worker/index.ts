import { onRequestGet as healthGet } from '../functions/api/health';
import { onRequestGet as setupConfigGet } from '../functions/api/setup/config';
import { onRequestPost as verifyOwnerEmailPost } from '../functions/api/setup/verify-owner-email';
import { onRequestPost as validateOrderPost } from '../functions/api/orders/validate';
import { onRequestGet as mediaGet } from '../functions/api/media/[id]';

interface AssetsBinding {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  INITIAL_OWNER_EMAIL?: string;
}

function withSecurityHeaders(res: Response, isAdmin: boolean): Response {
  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (isAdmin) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('X-Frame-Options', 'DENY');
  } else {
    headers.set('X-Frame-Options', 'SAMEORIGIN');
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // API endpoints
    if (pathname === '/api/health' && request.method === 'GET') {
      return healthGet();
    }
    if (pathname === '/api/setup/config' && request.method === 'GET') {
      return setupConfigGet({ env });
    }
    if (pathname === '/api/setup/verify-owner-email' && request.method === 'POST') {
      return verifyOwnerEmailPost({ request, env });
    }
    if (pathname === '/api/orders/validate' && request.method === 'POST') {
      return validateOrderPost({ request });
    }
    if (pathname.startsWith('/api/media/') && request.method === 'GET') {
      const mediaId = pathname.slice('/api/media/'.length);
      return mediaGet(mediaId);
    }
    if (pathname.startsWith('/api/')) {
      return Response.json({ error: 'API endpoint not found' }, { status: 404 });
    }

    // Isolated Admin Dashboard route (serves admin.html with noindex headers)
    if (pathname === '/admin' || pathname.startsWith('/admin/') || pathname === '/admin.html') {
      const adminUrl = new URL('/admin.html', url.origin);
      const res = await env.ASSETS.fetch(new Request(adminUrl.toString(), { method: 'GET' }));
      return withSecurityHeaders(res, true);
    }

    // Customer Storefront SPA & static assets
    const res = await env.ASSETS.fetch(request);
    return withSecurityHeaders(res, false);
  },
};
