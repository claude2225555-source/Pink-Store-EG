import type { StorefrontRoute } from '../storefront/components/Header';

const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

export function routeToSearch(route: StorefrontRoute): string {
  const params = new URLSearchParams();
  switch (route.page) {
    case 'home':
      return '';
    case 'shop':
      params.set('page', 'shop');
      if (route.categoryId && SAFE_ID_RE.test(route.categoryId)) {
        params.set('category', route.categoryId);
      }
      if (route.filter === 'new' || route.filter === 'featured') {
        params.set('filter', route.filter);
      }
      break;
    case 'product':
      if (SAFE_ID_RE.test(route.productId)) {
        params.set('product', route.productId);
      }
      break;
    case 'categories':
      params.set('page', 'categories');
      break;
    case 'contact':
      params.set('page', 'contact');
      break;
    case 'checkout':
      params.set('page', 'checkout');
      break;
    case 'track':
      params.set('page', 'track');
      break;
    case 'account':
      params.set('page', 'account');
      break;
    case 'policy':
      params.set('policy', route.kind);
      break;
    case 'order-success':
      params.set('page', 'order-success');
      break;
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function searchToRoute(search: string): StorefrontRoute {
  const params = new URLSearchParams(search);
  const productId = params.get('product');
  if (productId && SAFE_ID_RE.test(productId)) {
    return { page: 'product', productId };
  }

  const policy = params.get('policy');
  if (policy === 'shipping' || policy === 'returns' || policy === 'privacy') {
    return { page: 'policy', kind: policy };
  }

  const page = params.get('page');
  if (page === 'shop') {
    const categoryId = params.get('category') || undefined;
    const filterParam = params.get('filter');
    const filter = filterParam === 'new' || filterParam === 'featured' ? filterParam : undefined;
    return {
      page: 'shop',
      categoryId: categoryId && SAFE_ID_RE.test(categoryId) ? categoryId : undefined,
      filter,
    };
  }
  if (page === 'categories') return { page: 'categories' };
  if (page === 'contact') return { page: 'contact' };
  if (page === 'checkout') return { page: 'checkout' };
  if (page === 'track') return { page: 'track' };
  if (page === 'account') return { page: 'account' };

  return { page: 'home' };
}
