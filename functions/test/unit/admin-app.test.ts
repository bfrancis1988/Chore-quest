import { deleteApp, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { afterEach, describe, expect, it } from 'vitest';
import { ensureApp } from '../../src/admin';

describe('ensureApp', () => {
  afterEach(async () => {
    await Promise.all(getApps().map((a) => deleteApp(a)));
  });

  it('makes the default app even when another named app already exists', () => {
    // What firebase-functions does before a callable runs.
    initializeApp({ projectId: 'demo-test' }, '__FIREBASE_FUNCTIONS_SDK__');
    ensureApp();
    expect(getApp().name).toBe('[DEFAULT]');
  });

  it('does not make a second default app', () => {
    ensureApp();
    ensureApp();
    expect(getApps().filter((a) => a.name === '[DEFAULT]')).toHaveLength(1);
  });
});
