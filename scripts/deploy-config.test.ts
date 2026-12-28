import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllowedOrigins,
  computeDeploymentEnv,
  extractHostname,
  formatGcloudEnvVarsArg,
  normalizeOrigin,
  parseAllowedOriginsEnv,
} from './deploy-config.ts';

describe('deploy-config', () => {
  it('normalizes trailing slashes and paths to strict origins', () => {
    assert.equal(normalizeOrigin('https://shop.web.app/some/path/'), 'https://shop.web.app');
    assert.equal(normalizeOrigin('  https://api.run.app///  '), 'https://api.run.app');
  });

  it('rejects wildcard and invalid origins', () => {
    assert.throws(() => normalizeOrigin('*'));
    assert.throws(() => normalizeOrigin('https://*.web.app'));
    assert.throws(() => normalizeOrigin('ftp://example.com'));
    assert.throws(() => normalizeOrigin('not-a-url'));
    assert.throws(() => normalizeOrigin('   '));
  });

  it('deduplicates allowed origins and rejects empty lists', () => {
    assert.equal(
      buildAllowedOrigins([
        'https://shop.web.app/',
        'https://admin.web.app',
        'https://shop.web.app/cart',
      ]),
      'https://shop.web.app,https://admin.web.app',
    );
    assert.throws(() => buildAllowedOrigins(['', '   ']));
  });

  it('parses ALLOWED_ORIGINS safely without admitting wildcards or malformed items', () => {
    const parsed = parseAllowedOriginsEnv(
      'https://shop.web.app/, *, https://*.bad.com, invalid, https://admin.web.app/login',
    );
    assert.deepEqual(Array.from(parsed), ['https://shop.web.app', 'https://admin.web.app']);
  });

  it('computes full deployment env and bare authorized hostnames', () => {
    const env = computeDeploymentEnv({
      apiBaseUrl: 'https://pink-api.run.app/',
      storefrontUrl: 'https://pink-store-eg-shop.web.app/',
      adminUrl: 'https://pink-store-eg-admin.web.app/',
      extraOrigins: ['https://custom-shop.com/'],
      initialOwnerEmail: 'Owner@Example.com ',
    });
    assert.equal(env.VITE_API_BASE_URL, 'https://pink-api.run.app');
    assert.equal(
      env.ALLOWED_ORIGINS,
      'https://pink-store-eg-shop.web.app,https://pink-store-eg-admin.web.app,https://custom-shop.com',
    );
    assert.deepEqual(env.authorizedDomains, [
      'pink-store-eg-shop.web.app',
      'pink-store-eg-admin.web.app',
      'custom-shop.com',
    ]);
    assert.equal(env.INITIAL_OWNER_EMAIL, 'owner@example.com');
  });

  it('extracts hostname and formats gcloud env vars with custom delimiter for commas', () => {
    assert.equal(extractHostname('https://pink-store-eg-admin.web.app/login'), 'pink-store-eg-admin.web.app');
    assert.equal(
      formatGcloudEnvVarsArg({
        NODE_ENV: 'production',
        ALLOWED_ORIGINS: 'https://a.web.app,https://b.web.app',
      }),
      '^@^NODE_ENV=production@ALLOWED_ORIGINS=https://a.web.app,https://b.web.app',
    );
  });
});
