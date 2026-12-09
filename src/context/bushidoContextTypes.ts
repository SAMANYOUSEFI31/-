import {
  AdminUserItem,
  Cycle,
  CycleMetrics,
  DailyLog,
  FailureReason,
  FailureTime,
  HabitKey,
  SystemSettings,
  UserProfile
} from '../types';

/**
 * Full Bushido context contract. Stable public surface for `useBushido()`.
 * Domain facades in `./facades/*` select slices without changing this shape.
 */
export interface BushidoContextType {
  authToken: string | null;
  systemState: {
    cycles: Cycle[];
    logs: DailyLog[];
    settings: SystemSettings;
    userProfile: UserProfile;
  };
  user: UserProfile;
  logs: DailyLog[];
  activeCycleId: string;
  selectedDate: string;
  activeTab: string;
  currentCycle: Cycle | null;
  cycleMetrics: CycleMetrics | null;
  impersonatingUser: AdminUserItem | null;
  autopsyTargetLog: DailyLog | null;
  isPaymentModalOpen: boolean;
  isAuthModalOpen: boolean;
  isResetConfirmOpen: boolean;
  appToastMessage: string | null;

  isAutopsyLocked: boolean;
  unresolvedAutopsyLog: DailyLog | null;

  selectDate: (date: string) => void;
  setActiveTab: (tab: string) => void;
  setActiveCycleId: (id: string) => void;

  updateLog: (log: DailyLog) => Promise<void>;
  updateCycle: (cycle: Cycle) => Promise<void>;
  deleteCycle: (cycleId: string) => Promise<void>;
  createNewCycle: (input: {
    title: string;
    startDate: string;
    targetTheme: string;
    customHabitTitle?: string;
    customHabitSubtitle?: string;
  }) => Promise<void>;
  updateUserProfile: (profile: UserProfile) => Promise<void>;
  updateSettings: (settings: SystemSettings) => Promise<void>;
  syncOfflineDataToServer: () => Promise<void>;
  exportData: () => void;
  confirmResetData: () => void;

  toggleHabit: (date: string, habitKey: HabitKey) => Promise<void>;
  submitAutopsy: (
    logDate: string,
    failureReason: FailureReason,
    failureTime: FailureTime,
    autopsyNotes: string,
    countermeasure: string
  ) => Promise<void>;

  handleAuthSuccess: (token: string, user: UserProfile) => void;
  handleQuickLogin: (role: 'admin' | 'test_user') => Promise<void>;
  handleImpersonateUser: (user: AdminUserItem) => Promise<void>;
  handleExitImpersonation: () => Promise<void>;
  handleLogout: () => void;
  refreshUserProfile: () => Promise<void>;

  openAutopsy: (log: DailyLog) => void;
  closeAutopsy: () => void;
  openPaymentModal: () => void;
  closePaymentModal: () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  openResetConfirm: () => void;
  closeResetConfirm: () => void;
  showAppToast: (message: string) => void;
  closeAppToast: () => void;
}

export type BushidoSessionFacade = Pick<
  BushidoContextType,
  | 'authToken'
  | 'user'
  | 'impersonatingUser'
  | 'handleAuthSuccess'
  | 'handleQuickLogin'
  | 'handleImpersonateUser'
  | 'handleExitImpersonation'
  | 'handleLogout'
  | 'refreshUserProfile'
  | 'updateUserProfile'
  | 'isAuthModalOpen'
  | 'openAuthModal'
  | 'closeAuthModal'
>;

export type BushidoCycleFacade = Pick<
  BushidoContextType,
  | 'systemState'
  | 'logs'
  | 'activeCycleId'
  | 'selectedDate'
  | 'currentCycle'
  | 'cycleMetrics'
  | 'selectDate'
  | 'setActiveCycleId'
  | 'updateLog'
  | 'updateCycle'
  | 'deleteCycle'
  | 'createNewCycle'
  | 'toggleHabit'
  | 'submitAutopsy'
  | 'isAutopsyLocked'
  | 'unresolvedAutopsyLog'
  | 'autopsyTargetLog'
  | 'openAutopsy'
  | 'closeAutopsy'
>;

export type BushidoSyncStatusFacade = Pick<
  BushidoContextType,
  'authToken' | 'syncOfflineDataToServer' | 'exportData' | 'confirmResetData' | 'updateSettings'
>;

export type BushidoUiFacade = Pick<
  BushidoContextType,
  | 'activeTab'
  | 'setActiveTab'
  | 'isPaymentModalOpen'
  | 'isAuthModalOpen'
  | 'isResetConfirmOpen'
  | 'appToastMessage'
  | 'openPaymentModal'
  | 'closePaymentModal'
  | 'openAuthModal'
  | 'closeAuthModal'
  | 'openResetConfirm'
  | 'closeResetConfirm'
  | 'showAppToast'
  | 'closeAppToast'
>;
