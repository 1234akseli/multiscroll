import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isValidPushEndpoint } from '../server/pushService.ts';
import * as dbSchema from '../src/db/schema.ts';

const ROOT_DIR = process.cwd();

describe('Web Push SSRF endpoint validation', () => {
  it('accepts trusted HTTPS push endpoints and rejects local/non-HTTPS URLs', () => {
    assert.equal(
      isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/sample-token-123'),
      true
    );
    assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
    assert.equal(isValidPushEndpoint('https://localhost/push'), false);
    assert.equal(isValidPushEndpoint('https://service.internal/push'), false);
    assert.equal(isValidPushEndpoint('https://printer.local/push'), false);
    assert.equal(isValidPushEndpoint(`https://fcm.googleapis.com/${'a'.repeat(2050)}`), false);
  });
});

describe('Cloud security rules, schema, and mobile packaging manifests', () => {
  it('enforces strict UID-scoped upload limits and default-deny in storage.rules', () => {
    const storageRules = fs.readFileSync(path.join(ROOT_DIR, 'storage.rules'), 'utf8');
    assert.match(storageRules, /rules_version\s*=\s*'2'/);
    assert.match(storageRules, /request\.auth\.uid\s*==\s*uid/);
    assert.match(storageRules, /email_verified/);
    assert.match(storageRules, /100\s*\*\s*1024\s*\*\s*1024/);
    assert.match(storageRules, /allow read, write: if false;/);
  });

  it('contains default-deny catch-all in firestore.rules', () => {
    const firestoreRules = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
    assert.match(firestoreRules, /rules_version\s*=\s*'2'/);
    assert.match(firestoreRules, /allow read, write: if false;/);
  });

  it('exposes all distributed PostgreSQL Drizzle tables', () => {
    const expectedTables = [
      'users',
      'posts',
      'stories',
      'paymentTransactions',
      'creatorPayouts',
      'pushSubscriptions',
      'errorEvents',
      'kvDocuments',
    ];
    for (const tableName of expectedTables) {
      assert.ok(tableName in dbSchema, `Missing Drizzle table export: ${tableName}`);
    }
  });

  it('provides valid mobile packaging manifests for Capacitor, Android TWA, and iOS Universal Links', () => {
    const capConfig = fs.readFileSync(path.join(ROOT_DIR, 'capacitor.config.ts'), 'utf8');
    assert.match(capConfig, /appName:\s*'MultiScroll'/);

    const assetLinks = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'public/.well-known/assetlinks.json'), 'utf8')
    );
    assert.ok(Array.isArray(assetLinks) && assetLinks.length > 0);
    assert.ok(Array.isArray(assetLinks[0]?.relation));

    const aasa = JSON.parse(
      fs.readFileSync(
        path.join(ROOT_DIR, 'public/.well-known/apple-app-site-association'),
        'utf8'
      )
    );
    assert.ok(Array.isArray(aasa?.applinks?.details) && aasa.applinks.details.length > 0);
  });
});
