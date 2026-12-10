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
import { SystemState, UserProfile } from '../../src/types.js';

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
  describe('2. JSON export removed (owner decision 8, ADR-027 §6)', () => {
    // The narrowed export DTO tests (5–10) were retired with the export itself:
    // Saman chose «همه حذف شود» — no JSON download, no JSON backup path anywhere.
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

    it('5. storageUtils no longer builds an export payload', () => {
      assert.equal((storageUtils as Record<string, unknown>).buildExportPayload, undefined);
    });

    it('6. no JSON download or export prop remains in the app surface', () => {
      for (const rel of [
        'src/App.tsx',
        'src/context/BushidoContext.tsx',
        'src/app/AppTabShell.tsx',
        'src/features/profile/ProfileSettingsView.tsx',
        'src/features/profile/components/ProfileSystemSection.tsx',
      ]) {
        const src = read(rel);
        assert.ok(!src.includes('bushido-discipline-backup'), `${rel} still downloads a JSON backup`);
        assert.ok(!/onExportData|exportData\b|buildExportPayload/.test(src), `${rel} still wires an export`);
      }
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
      tier: 'free',
      isVip: false,
      isAdmin: false,
      activeCycleLimit: 1
    };

    it('11. Tampered authenticated Local Storage cannot elevate isAdmin', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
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

    it('12. Tampered authenticated Local Storage cannot elevate isVip', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          isVip: true,
          vipExpiresAt: '2099-01-01'
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.isVip, false);
      assert.equal(loaded.userProfile.vipExpiresAt, undefined);
    });

    it('13. Tampered stored Tier and activeCycleLimit do not replace trusted baseline values', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: 'auth-user-normal',
          name: 'کاربر هکر',
          tier: 'vip_samurai',
          activeCycleLimit: 99
        }
      };

      storageMock[getScopedStorageKey('auth-user-normal')] = JSON.stringify(tamperedStorage);
      const loaded = loadStoredSystemState('auth-user-normal');

      assert.equal(loaded.userProfile.tier, 'free');
      assert.equal(loaded.userProfile.activeCycleLimit, 1);
    });

    it('14. Tampered payment, tokenVersion, email and phone fields are ignored', () => {
      const tamperedStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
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

    it('15. Tampered Guest storage cannot create Admin, VIP, or paid tier state', () => {
      const tamperedGuestStorage = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: {
          id: '',
          name: 'مهمان متقلب',
          isAdmin: true,
          isVip: true,
          tier: 'vip_samurai',
          activeCycleLimit: 10,
          paymentRefId: 'FAKE_PAYMENT'
        }
      };

      storageMock[getScopedStorageKey(null)] = JSON.stringify(tamperedGuestStorage);
      const loaded = loadStoredSystemState(null);

      assert.equal(loaded.userProfile.isAdmin, false);
      assert.equal(loaded.userProfile.isVip, false);
      assert.equal(loaded.userProfile.tier, 'free');
      assert.equal(loaded.userProfile.activeCycleLimit, 1);
      assert.equal(loaded.userProfile.paymentRefId, undefined);
    });

    it('16. Explicitly allowed local Profile preferences (name, accentTheme, nightOwlCutoffHour) restore correctly', () => {
      const validCustomPreferences = {
        cycles: [],
        logs: [],
        settings: { id: 's', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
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
        cycles: [{ id: 'c-a', title: 'چرخه A', startDate: '2026-09-01', endDate: '2026-11-29', targetTheme: 'amber', isArchived: false, reportRead: false, inheritedStreak: 1 }],
        logs: [],
        settings: { id: 's-a', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 1, allTimeMaxScore: 1, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
        userProfile: { id: 'user-a', name: 'کاربر A' }
      });

      storageMock[userBKey] = JSON.stringify({
        cycles: [{ id: 'c-b', title: 'چرخه B', startDate: '2026-09-01', endDate: '2026-11-29', targetTheme: 'crimson', isArchived: false, reportRead: false, inheritedStreak: 2 }],
        logs: [],
        settings: { id: 's-b', platformName: 'OS', centralEngineName: 'E', allTimeMaxStreak: 2, allTimeMaxScore: 2, allTimeMaxStandardDays: 0, nightOwlCutoffHour: 4 },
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
        tier: 'free',
        isVip: false,
        isAdmin: false,
        activeCycleLimit: 1
      };

      const { freshState, activeCycleId } = resetAccountState(sampleUser);
      assert.ok(freshState);
      assert.ok(activeCycleId);
      assert.equal(freshState.userProfile.id, 'user-test-reset');
      assert.equal(freshState.cycles.length, 1);

    });
  });
});
