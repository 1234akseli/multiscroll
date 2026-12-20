import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHandleInput,
  validateUniqueHandle,
  validateDisplayName,
  moderateContent,
  validateMediaAttachment,
} from '../src/utils/accountValidation.ts';
import { sanitizeBannerUrl } from '../src/utils/profileBanner.ts';
import { fromEur, toEur, normalizeCurrencyCode } from '../src/utils/currency.ts';

describe('Account handles, display names, and moderation guards', () => {
  it('normalizes handles cleanly without accents or leading @', () => {
    assert.equal(normalizeHandleInput('@Créateur Étoile'), 'createur_etoile');
    assert.equal(normalizeHandleInput('Multi Demo 99!'), 'multi_demo_99');
  });

  it('enforces handle length, reserved names, and safe character rules', () => {
    assert.equal(validateUniqueHandle('ab').valid, false);
    assert.equal(validateUniqueHandle('12345').valid, false);
    assert.equal(validateUniqueHandle('_alpha_').valid, false);
    assert.equal(validateUniqueHandle('admin').valid, false);
    assert.equal(validateUniqueHandle('multiscroll').valid, false);

    const ok = validateUniqueHandle('@NovaCreator_01');
    assert.equal(ok.valid, true);
    assert.equal(ok.clean, 'novacreator_01');
  });

  it('validates display names with whitespace normalization', () => {
    assert.equal(validateDisplayName('A').valid, false);
    const ok = validateDisplayName('  Studio   Nova  ');
    assert.equal(ok.valid, true);
    assert.equal(ok.clean, 'Studio Nova');
  });

  it('blocks XSS scripts and dangerous URLs in comments and banners', () => {
    const xss = moderateContent('<script>alert(1)</script>', 'comment');
    assert.equal(xss.allowed, false);
    assert.equal(xss.code, 'xss_blocked');

    const safe = moderateContent('Super court-métrage sci-fi !', 'comment');
    assert.equal(safe.allowed, true);

    assert.equal(sanitizeBannerUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeBannerUrl('https://cdn.example.com/evil.svg'), '');
    assert.equal(sanitizeBannerUrl('preset:cyber'), 'preset:cyber');
  });

  it('blocks SVG/HTML payloads in media attachments while allowing PNG/GIF', () => {
    assert.equal(
      validateMediaAttachment('data:image/svg+xml;base64,PHN2Zz4=').valid,
      false
    );
    assert.equal(
      validateMediaAttachment('https://example.com/file.svg', 'image/svg+xml').valid,
      false
    );
    assert.equal(
      validateMediaAttachment('https://storage.googleapis.com/demo/cover.png').valid,
      true
    );
    const gifRes = validateMediaAttachment('/uploads/demo/anim.gif');
    assert.equal(gifRes.valid, true);
    assert.equal(gifRes.mediaType, 'gif');
  });
});

describe('Currency conversions', () => {
  it('normalizes currency codes and converts EUR cleanly', () => {
    assert.equal(normalizeCurrencyCode('usd'), 'USD');
    assert.equal(normalizeCurrencyCode('UNKNOWN'), 'EUR');
    assert.equal(fromEur(10, 'EUR'), 10);
    assert.equal(toEur(10, 'EUR'), 10);
    assert.ok(fromEur(10, 'USD') > 10);
  });
});
