import test from 'node:test';
import assert from 'node:assert/strict';
import { routeToSearch, searchToRoute } from './routing';
import { optimizeCloudinaryUrl } from './imageUpload';

test('Storefront routing round-trips product, shop, categories, and policy links', () => {
  assert.equal(routeToSearch({ page: 'home' }), '');
  assert.deepEqual(searchToRoute(''), { page: 'home' });

  const prodSearch = routeToSearch({ page: 'product', productId: 'prod_123' });
  assert.equal(prodSearch, '?product=prod_123');
  assert.deepEqual(searchToRoute(prodSearch), { page: 'product', productId: 'prod_123' });

  const shopSearch = routeToSearch({ page: 'shop', categoryId: 'cat_dresses', filter: 'new' });
  assert.equal(shopSearch, '?page=shop&category=cat_dresses&filter=new');
  assert.deepEqual(searchToRoute(shopSearch), {
    page: 'shop',
    categoryId: 'cat_dresses',
    filter: 'new',
  });

  const policySearch = routeToSearch({ page: 'policy', kind: 'returns' });
  assert.equal(policySearch, '?policy=returns');
  assert.deepEqual(searchToRoute(policySearch), { page: 'policy', kind: 'returns' });
});

test('Storefront routing rejects invalid IDs and unknown pages safely', () => {
  assert.deepEqual(searchToRoute('?product=<script>'), { page: 'home' });
  assert.deepEqual(searchToRoute('?policy=invalid'), { page: 'home' });
  assert.deepEqual(searchToRoute('?page=unknown'), { page: 'home' });
  assert.deepEqual(searchToRoute('?page=shop&category=bad/id&filter=hack'), {
    page: 'shop',
    categoryId: undefined,
    filter: undefined,
  });
});

test('Cloudinary URL optimizer injects f_auto,q_auto safely once', () => {
  const raw = 'https://res.cloudinary.com/demo/image/upload/v123/pink-store-eg/dress.jpg';
  const opt = optimizeCloudinaryUrl(raw);
  assert.equal(
    opt,
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v123/pink-store-eg/dress.jpg',
  );
  assert.equal(optimizeCloudinaryUrl(opt), opt);
  assert.equal(
    optimizeCloudinaryUrl('https://example.com/image/upload/a.jpg'),
    'https://example.com/image/upload/a.jpg',
  );
});
