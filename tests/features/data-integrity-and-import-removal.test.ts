import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as storageUtils from '../../src/sync/storageUtils.js';
import {
  loadStoredSystemState,
  writeStateDirect,
  sanitizeSystemState,
  getScopedStorageKey,
  resetAccountState
} from '../../src/sync/storageUtils.js';
import { GUEST_USER_PROFILE, createInitialSystemState } from '../../src/data/initialData.js';
import { SystemState, UserProfile } from '../../shared/types.js';

describe('Phase 6.3A: Data Integrity Hardening & JSON Import Removal', () => {
  const storageMock: Record<string, string> = {};

  beforeEach(() => {
    for (const k in storageMock) delete storageMock[k];

    if (typeof globalThis.window === 'undefined') {
      (globalThis as any).window = {
        localStorage: {
          getItem: (key: string) => storageMock[key] ?? null,
          setItem: (key: string, val: string) => { storageMock[key] = String(val); },
          removeItem: (key: string) => { delete storageMock[key]; },
          clear: () => { for (const k in storageMock) delete storageMock[k]; }
        },
        sessionStorage: {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
          clear: () => {}
        }
      };
      (globalThis as any).localStorage = (globalThis as any).window.localStorage;
    }
  });

  // ===========================================================================
  // 1. IMPORT REMOVAL & CONTRACT ENFORCEMENT
  // ===========================================================================
  describe('1. Import Mechanism Removal & Static Surface Verification', () => {
    it('1. storageUtils no longer exposes importAccountState', () => {
      assert.equal((storageUtils as any).importAccountState, undefined);
    });

    it('2. App.tsx no longer contains handleImportData or importAccountState', () => {
      const appContent = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
      assert.ok(!appContent.includes('importAccountState'), 'App.tsx should not import importAccountState');
      assert.ok(!appContent.includes('handleImportData'), 'App.tsx should not contain handleImportData');
    });

    it('3. ProfileSettingsView and ArchivesView no longer expose onImportData or import callbacks', () => {
      const profileSettingsContent = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/profile/ProfileSettingsView.tsx'),
        'utf-8'
      );
      assert.ok(!profileSettingsContent.includes('onImportData'), 'ProfileSettingsView should not have onImportData');
      assert.ok(!profileSettingsContent.includes('handleFileChange'), 'ProfileSettingsView should not have file reader');

      // Legacy DatabaseView stub retired; /database canonicalizes to ArchivesView.
      assert.equal(
        fs.existsSync(path.resolve(process.cwd(), 'src/components/DatabaseView.tsx')),
        false,
        'DatabaseView compatibility stub should be removed'
      );
      const archivesViewContent = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/archives/ArchivesView.tsx'),
        'utf-8'
      );
      assert.ok(!archivesViewContent.includes('onImportData'), 'ArchivesView should not have onImportData');
      assert.ok(!archivesViewContent.includes('handleFileImport'), 'ArchivesView should not have handleFileImport');
    });

    it('4. No file input for JSON restoration remains in settings or archives views', () => {
      const profileSettingsContent = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/profile/ProfileSettingsView.tsx'),
        'utf-8'
      );
      assert.ok(!profileSettingsContent.includes('accept=".json"'), 'ProfileSettingsView should not have .json file input');

      const archivesViewContent = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/archives/ArchivesView.tsx'),
        'utf-8'
      );
      assert.ok(!archivesViewContent.includes('accept=".json"'), 'ArchivesView should not have .json file input');
    });
  });

  // ===========================================================================
  // 2. EXPORT FUNCTIONALITY & PRIVACY FILTERING
  // ===========================================================================
  describe('2. Account backup: one JSON, only under privacy, never gated, no import (PRD 4.2, الف۳)', () => {
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

    it('5. storageUtils still does not own export; the backup builder lives in dataExport, JSON only', () => {
      assert.equal((storageUtils as Record<string, unknown>).buildExportPayload, undefined);
      const src = read('src/sync/dataExport.ts');
      assert.match(src, /buildExportPayload/);
      assert.doesNotMatch(src, /buildLogsCsv|text\/csv/);
    });

    it('6. the backup sits in «حریم خصوصی و داده‌ها» of the account section, never in general settings, never gated', () => {
      const account = read('src/features/profile/components/ProfileAccountSection.tsx');
      assert.match(account, /حریم خصوصی و داده‌ها/);
      assert.match(account, /buildExportPayload/);
      assert.doesNotMatch(account, /isVip|resolveOfferStatus|passExpiresAt|hasUsablePass/);
      const settings = read('src/features/profile/components/ProfileSystemSection.tsx');
      assert.doesNotMatch(settings, /buildExportPayload|خروجی|CSV/);
    });

    it('7. no import path exists in the client or the server', () => {
      const offenders: string[] = [];
      const walk = (dir: string) => {
        for (const e of fs.readdirSync(path.join(process.cwd(), dir), { withFileTypes: true })) {
          const rel = path.join(dir, e.name);
          if (e.isDirectory()) walk(rel);
          else if (/\.(ts|tsx)$/.test(e.name) && /\/api\/(me\/)?import|importBackup|restoreFromBackup/.test(read(rel))) offenders.push(rel);
        }
      };
      ['src', 'server', 'shared'].forEach(walk);
      assert.deepEqual(offenders, []);
    });
  });

  // ===========================================================================
  // 3. TAMPERED LOCAL STORAGE HYDRATION PROTECTION
  // ===========================================================================
  describe('3. Client Hydration Security & Storage Protection Policy', () => {
    const trustedAuthUser: UserProfile = {
      id: 'auth-user-normal',
      name: 'کاربر عادی',
      email: 'user@bushido.io',
      phoneNumber: '+989111111111',
      isAdmin: false,
    };

    it('11. Tampered authenticated Local Storage cannot elevate isAdmin', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          isAdmin: true
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.isAdmin, false);
    });

    it('12. Tampered authenticated Local Storage cannot grant a Cycle Pass', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          passPlanId: 'cycle_pass_annual',
          passExpiresAt: '2099-01-01T00:00:00.000Z',
          freeSeasonEndsOn: null
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.passPlanId, null);
      assert.equal(loaded.userProfile.passExpiresAt, null);
    });

    it('13. Tampered free-season marker is reset and unknown fields are dropped', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          freeSeasonEndsOn: '2000-01-01',
          activeCycleLimit: 99
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.freeSeasonEndsOn, null);
      assert.equal((loaded.userProfile as any).activeCycleLimit, undefined);
    });

    it('14. Tampered payment, tokenVersion, email and phone fields are ignored', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          paymentRefId: 'FORGED_REF_ID',
          tokenVersion: 999,
          email: 'injected@hacker.io',
          phoneNumber: '+989000000000'
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.paymentRefId, undefined);
      assert.equal((loaded.userProfile as any).tokenVersion, undefined);
      assert.equal(loaded.userProfile.email, '');
      assert.equal(loaded.userProfile.phoneNumber, '');
      assert.notEqual(loaded.userProfile.email, 'injected@hacker.io');
      assert.notEqual(loaded.userProfile.phoneNumber, '+989000000000');
    });

    it('15. Tampered Guest storage cannot create Admin or Cycle Pass state', () => {
      const tamperedGuestStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: '',
          name: 'مهمان متقلب',
          isAdmin: true,
          passPlanId: 'cycle_pass_annual',
          passExpiresAt: '2099-01-01T00:00:00.000Z',
          activeCycleLimit: 10,
          paymentRefId: 'FAKE_PAYMENT'
        }
      };

      storageMock[getScopedStorageKey(null)] = JSON.stringify(tamperedGuestStorage);
      const loaded = loadStoredSystemState(null);

      assert.equal(loaded.userProfile.isAdmin, false);
      assert.equal(loaded.userProfile.passExpiresAt, null);
      assert.equal((loaded.userProfile as any).activeCycleLimit, undefined);
      assert.equal(loaded.userProfile.paymentRefId, undefined);
    });

    it('16. Explicitly allowed local Profile preferences (name, accentTheme, nightOwlCutoffHour) restore correctly', () => {
      const validCustomPreferences = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'سهراب سامورایی',
          accentTheme: 'emerald',
          nightOwlCutoffHour: 3
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(validCustomPreferences);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.name, 'سهراب سامورایی');
      assert.equal(loaded.userProfile.accentTheme, 'emerald');
      assert.equal(loaded.userProfile.nightOwlCutoffHour, 3);
    });

    it('17. Account-scoped ownership remains unchanged and partition-isolated', () => {
      const userAKey = getScopedStorageKey('user-a');
      const userBKey = getScopedStorageKey('user-b');

      storageMock[userAKey] = JSON.stringify({
        cycles: [{ id: 'c-a', title: 'فصل A', startDate: '2026-09-01', endDate: '2026-11-29', targetTheme: 'amber', isArchived: false, reportRead: false, inheritedStreak: 1 }],
        logs: [],
        settings: { id: 's-a', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 1, allTimeMaxMasteryDays: 1, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: { id: 'user-a', name: 'کاربر A' }
      });

      storageMock[userBKey] = JSON.stringify({
        cycles: [{ id: 'c-b', title: 'فصل B', startDate: '2026-09-01', endDate: '2026-11-29', targetTheme: 'crimson', isArchived: false, reportRead: false, inheritedStreak: 2 }],
        logs: [],
        settings: { id: 's-b', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 2, allTimeMaxMasteryDays: 2, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: { id: 'user-b', name: 'کاربر B' }
      });

      const loadedA = loadStoredSystemState('user-a');
      const loadedB = loadStoredSystemState('user-b');

      assert.equal(loadedA.cycles[0].id, 'c-a');
      assert.equal(loadedB.cycles[0].id, 'c-b');
      assert.equal(loadedA.userProfile.id, 'user-a');
      assert.equal(loadedB.userProfile.id, 'user-b');
    });

    it('18. Reset behavior remains functional (export removed: owner decision 8)', () => {
      const sampleUser: UserProfile = {
        id: 'user-test-reset',
        name: 'کاربر تست',
        email: 'test@bushido.io',
        phoneNumber: '',
        isAdmin: false,
      };

      const { freshState, activeCycleId } = resetAccountState(sampleUser);
      assert.ok(freshState);
      assert.ok(activeCycleId);
      assert.equal(freshState.userProfile.id, 'user-test-reset');
      assert.equal(freshState.cycles.length, 1);

    });
  });
});
