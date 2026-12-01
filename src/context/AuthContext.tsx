import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword as fbUpdatePassword
} from 'firebase/auth';
import { doc, getDoc, getDocFromServer, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { AppSettings, LoginBackgroundConfig, PublicBranding, UserRole, ViewerSettings } from '../types';
import {
  DEFAULT_LOGIN_BACKGROUND,
  DEFAULT_PASTORS_HEART_IMAGE_FOCUS,
  clampHeroBrightness,
  isValidChurchLogo,
  isValidChurchName,
  normalizeAccentColor,
  normalizeHomeHeroTitle,
  normalizeLoginBackground,
  normalizePastorsHeartFocus,
  readCachedBranding,
  readCachedLoginBackground,
  saveCachedBranding,
  saveCachedLoginBackground,
} from '../lib/brandingCache';
import { DEFAULT_COLOR_SCHEME, DEFAULT_THEME_ID, normalizeAppearance } from '../lib/themes';

export const DEFAULT_PUBLIC_BRANDING: PublicBranding = {
  churchName: 'Our Church',
  churchLogo: '',
  homeHeroTitle: '',
  homeWelcomeLine: '',
  homeIntroText: '',
  lessonsDriveFolderLink: '',
  pastorsHeartImageFocus: DEFAULT_PASTORS_HEART_IMAGE_FOCUS,
  accentColor: 'red',
  theme: DEFAULT_THEME_ID,
  colorScheme: DEFAULT_COLOR_SCHEME,
  clockStyle: 'digital',
  clockColor: 'white',
  weekStartDay: 'sunday',
  timeFormat: '12h',
  showDailyVerse: true,
  viewerMode: 'passcode',
  viewerPasscodeConfigured: false,
  viewerPasscodeVersion: 1,
  viewerIdleMinutes: 30,
};

interface ViewerUnlockRecord {
  code?: string;
  passcodeVersion?: number;
  updatedAt?: string;
}

interface AuthContextType {
  currentUser: User | null;
  role: UserRole;
  isSecretary: boolean;
  isSecretaryAccount: boolean;
  isViewer: boolean;
  username: string;
  loading: boolean;
  isInitialSetup: boolean;
  publicBranding: PublicBranding;
  publicBrandingLoading: boolean;
  publicBrandingServerVerified: boolean;
  publicBrandingExists: boolean;
  publicBrandingError: string | null;
  loginBackground: LoginBackgroundConfig;
  viewerUnlocked: boolean;
  viewerUnlockChecking: boolean;
  viewerPasscodeSubmitting: boolean;
  viewerUnlockError: string | null;
  anonymousAuthDisabled: boolean;
  viewerWelcomePending: boolean;
  dismissViewerWelcome: () => void;
  enterSecretaryWorkspace: () => void;
  login: (username: string, password: string) => Promise<void>;
  createInitialAccount: (username: string, password: string) => Promise<void>;
  enterViewerOpen: () => Promise<void>;
  enterViewerWithPasscode: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  recheckAuth: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const SESSION_WORKSPACE_KEY = 'lbbc_secretary_workspace';
const SESSION_WELCOME_KEY = 'lbbc_viewer_welcome_shown';

function readSessionFlag(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeSessionFlag(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.sessionStorage.setItem(key, '1');
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function resolveUserRole(user: User | null): UserRole {
  if (!user) return null;
  if (user.isAnonymous) return 'viewer';
  return 'secretary';
}

export function usernameToEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean || 'secretary'}@churchapp.local`;
}

export function emailToUsername(email: string | null | undefined): string {
  if (!email) return '';
  return email.split('@')[0];
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [anonymousAuthDisabled, setAnonymousAuthDisabled] = useState(false);

  const [publicBranding, setPublicBranding] = useState<PublicBranding>(() => {
    const cached = readCachedBranding();
    return {
      ...DEFAULT_PUBLIC_BRANDING,
      ...cached,
    };
  });
  const [publicBrandingLoading, setPublicBrandingLoading] = useState(true);
  const [publicBrandingServerVerified, setPublicBrandingServerVerified] = useState(false);
  const [publicBrandingExists, setPublicBrandingExists] = useState(false);
  const [publicBrandingError, setPublicBrandingError] = useState<string | null>(null);
  const [loginBackground, setLoginBackground] = useState<LoginBackgroundConfig>(() =>
    readCachedLoginBackground()
  );

  const [viewerUnlockRecord, setViewerUnlockRecord] = useState<ViewerUnlockRecord | null>(null);
  const [checkedUnlockUid, setCheckedUnlockUid] = useState<string | null>(null);
  const [viewerPasscodeSubmitting, setViewerPasscodeSubmitting] = useState(false);
  const [viewerUnlockError, setViewerUnlockError] = useState<string | null>(null);
  const [viewerWelcomePending, setViewerWelcomePending] = useState(false);
  const [isTransitioningAccess, setIsTransitioningAccess] = useState(false);
  const [secretaryWorkspaceActive, setSecretaryWorkspaceActive] = useState<boolean>(() =>
    readSessionFlag(SESSION_WORKSPACE_KEY)
  );
  const [authEpoch, setAuthEpoch] = useState(0);

  const authEventSeqRef = useRef(0);
  const anonSignInInFlightRef = useRef<Promise<User> | null>(null);
  const transitioningAccessRef = useRef(false);
  const secretaryWorkspaceActiveRef = useRef(secretaryWorkspaceActive);
  secretaryWorkspaceActiveRef.current = secretaryWorkspaceActive;

  const isSecretaryAccount = Boolean(currentUser && !currentUser.isAnonymous);
  const isSecretary = Boolean(isSecretaryAccount && secretaryWorkspaceActive);
  const isViewer = !isSecretary;

  const applyBrandingSnapshot = useCallback((exists: boolean, rawData?: Partial<PublicBranding>, fromServer = false) => {
    if (exists && rawData) {
      const safeChurchName = isValidChurchName(rawData.churchName)
        ? rawData.churchName.trim()
        : DEFAULT_PUBLIC_BRANDING.churchName;
      const safeChurchLogo = isValidChurchLogo(rawData.churchLogo) ? rawData.churchLogo : '';
      const safeAccentColor = normalizeAccentColor(rawData.accentColor, 'red');
      const normalizedAppearance = normalizeAppearance(rawData.theme, rawData.colorScheme);

      const nextBranding: PublicBranding = {
        ...DEFAULT_PUBLIC_BRANDING,
        ...rawData,
        churchName: safeChurchName,
        churchLogo: safeChurchLogo,
        homeHeroTitle: normalizeHomeHeroTitle(rawData.homeHeroTitle),
        homeWelcomeLine: typeof rawData.homeWelcomeLine === 'string' ? rawData.homeWelcomeLine : '',
        homeIntroText: typeof rawData.homeIntroText === 'string' ? rawData.homeIntroText : '',
        heroBrightness: typeof rawData.heroBrightness === 'number'
          ? clampHeroBrightness(rawData.heroBrightness)
          : undefined,
        lessonsHeroBrightness: typeof rawData.lessonsHeroBrightness === 'number'
          ? clampHeroBrightness(rawData.lessonsHeroBrightness)
          : undefined,
        lessonsDriveFolderLink: typeof rawData.lessonsDriveFolderLink === 'string'
          ? rawData.lessonsDriveFolderLink
          : '',
        pastorsHeartImageFocus: normalizePastorsHeartFocus(rawData.pastorsHeartImageFocus),
        accentColor: safeAccentColor,
        theme: normalizedAppearance.theme,
        colorScheme: normalizedAppearance.colorScheme,
        clockStyle: rawData.clockStyle === 'analog' ? 'analog' : 'digital',
        clockColor: rawData.clockColor === 'black' ? 'black' : 'white',
        viewerMode: rawData.viewerMode === 'open' ? 'open' : 'passcode',
        viewerPasscodeConfigured: !!rawData.viewerPasscodeConfigured,
        viewerPasscodeVersion: typeof rawData.viewerPasscodeVersion === 'number' ? rawData.viewerPasscodeVersion : 1,
        viewerIdleMinutes:
          rawData.viewerIdleMinutes === 0 ||
          rawData.viewerIdleMinutes === 15 ||
          rawData.viewerIdleMinutes === 30 ||
          rawData.viewerIdleMinutes === 60 ||
          rawData.viewerIdleMinutes === 120
            ? rawData.viewerIdleMinutes
            : 30,
      };
      setPublicBranding(nextBranding);
      setPublicBrandingExists(true);
      saveCachedBranding({
        churchName: safeChurchName,
        churchLogo: safeChurchLogo,
        accentColor: safeAccentColor,
        theme: normalizedAppearance.theme,
        colorScheme: normalizedAppearance.colorScheme,
      });
    } else {
      setPublicBranding(DEFAULT_PUBLIC_BRANDING);
      setPublicBrandingExists(false);
    }
    setPublicBrandingServerVerified(fromServer);
    setPublicBrandingError(null);
    setPublicBrandingLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const brandingRef = doc(db, 'public_branding', 'app');

    getDocFromServer(brandingRef)
      .then((snap) => {
        if (!active) return;
        applyBrandingSnapshot(snap.exists(), snap.data() as Partial<PublicBranding> | undefined, true);
      })
      .catch((err: any) => {
        if (!active) return;
        console.warn('Public branding server read check:', err);
        setPublicBrandingServerVerified(false);
        setPublicBrandingError(err?.code || err?.message || 'Unable to read public_branding/app from server');
        setPublicBrandingLoading(false);
      });

    const unsubBranding = onSnapshot(
      brandingRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return;
        // Never trust an initial or offline cached snapshot to reveal the passcode screen
        if (snapshot.metadata.fromCache) return;
        applyBrandingSnapshot(snapshot.exists(), snapshot.data() as Partial<PublicBranding> | undefined, true);
      },
      (err: any) => {
        if (!active) return;
        console.warn('Public branding snapshot check:', err);
        setPublicBrandingServerVerified(false);
        setPublicBrandingError(err?.code || err?.message || 'Unable to read public_branding/app');
        setPublicBrandingLoading(false);
      }
    );

    const loginBgRef = doc(db, 'public_branding', 'login_background');
    const unsubLoginBg = onSnapshot(loginBgRef, (snapshot) => {
      if (!active) return;
      if (snapshot.exists()) {
        const nextBg = normalizeLoginBackground(snapshot.data() as Partial<LoginBackgroundConfig>);
        setLoginBackground(nextBg);
        saveCachedLoginBackground(nextBg);
      } else {
        setLoginBackground(DEFAULT_LOGIN_BACKGROUND);
        saveCachedLoginBackground(DEFAULT_LOGIN_BACKGROUND);
      }
    }, (err: any) => {
      console.warn('Public login background snapshot check:', err);
    });

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (transitioningAccessRef.current) return;
      const seq = ++authEventSeqRef.current;

      if (!user) {
        try {
          if (!anonSignInInFlightRef.current) {
            anonSignInInFlightRef.current = signInAnonymously(auth)
              .then(async (cred) => {
                try {
                  await cred.user.getIdToken(true);
                } catch {
                  // Proceed cleanly
                }
                setAnonymousAuthDisabled(false);
                return cred.user;
              })
              .finally(() => {
                anonSignInInFlightRef.current = null;
              });
          }
          const anonUser = await anonSignInInFlightRef.current;
          if (authEventSeqRef.current !== seq) return;
          setRole('viewer');
          setCurrentUser(anonUser);
          setLoading(false);
        } catch (err: any) {
          if (authEventSeqRef.current !== seq) return;
          const code = err?.code || '';
          if (code === 'auth/admin-only-operation' || code === 'auth/operation-not-allowed') {
            setAnonymousAuthDisabled(true);
          }
          console.warn('Silent anonymous sign-in fallback:', err);
          setRole('viewer');
          setCurrentUser(null);
          setCheckedUnlockUid(null);
          setLoading(false);
        }
        return;
      }

      try {
        await user.getIdToken();
      } catch (err) {
        console.warn('ID token readiness check:', err);
      }
      if (authEventSeqRef.current !== seq) return;

      const resolved = resolveUserRole(user);
      setViewerUnlockRecord(null);
      setViewerUnlockError(null);
      if (!user.isAnonymous) {
        setCheckedUnlockUid(null);
      }

      const enteringSecretaryWorkspace = Boolean(!user.isAnonymous && secretaryWorkspaceActiveRef.current);
      if (enteringSecretaryWorkspace) {
        setViewerWelcomePending(false);
      }

      setRole(resolved);
      setCurrentUser(user);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubBranding();
      unsubLoginBg();
      unsubAuth();
    };
  }, [applyBrandingSnapshot, authEpoch]);

  useEffect(() => {
    if (
      !publicBrandingServerVerified ||
      !publicBrandingExists ||
      publicBrandingError ||
      !currentUser ||
      !currentUser.isAnonymous ||
      publicBranding.viewerMode === 'open'
    ) {
      setViewerUnlockRecord(null);
      setViewerUnlockError(null);
      if (!currentUser || !currentUser.isAnonymous) {
        setCheckedUnlockUid(null);
      }
      return;
    }

    let active = true;
    const targetUid = currentUser.uid;
    const unlockRef = doc(db, 'viewer_unlocks', targetUid);
    const unsubUnlock = onSnapshot(
      unlockRef,
      (snap) => {
        if (!active) return;
        // Ignore optimistic local writes so a rejected passcode never briefly unlocks Home
        if (snap.metadata.hasPendingWrites) return;
        setViewerUnlockRecord(snap.exists() ? (snap.data() as ViewerUnlockRecord) : null);
        setViewerUnlockError(null);
        setCheckedUnlockUid(targetUid);
      },
      (err: any) => {
        if (!active) return;
        console.warn('Viewer unlock snapshot check:', err);
        setViewerUnlockRecord(null);
        setViewerUnlockError(err?.code || err?.message || 'Unable to verify device unlock');
        setCheckedUnlockUid(targetUid);
      }
    );

    return () => {
      active = false;
      unsubUnlock();
    };
  }, [
    currentUser,
    publicBranding.viewerMode,
    publicBrandingServerVerified,
    publicBrandingExists,
    publicBrandingError,
    authEpoch,
  ]);

  const viewerUnlockChecking = useMemo(() => {
    if (isTransitioningAccess || loading || publicBrandingLoading) return true;
    if (isSecretary || isSecretaryAccount) return false;
    if (!publicBrandingServerVerified || publicBrandingError || !publicBrandingExists) return false;
    if (publicBranding.viewerMode !== 'passcode' || !publicBranding.viewerPasscodeConfigured) return false;
    if (viewerPasscodeSubmitting) return false;
    if (!currentUser || !currentUser.isAnonymous) return false;
    return checkedUnlockUid !== currentUser.uid;
  }, [
    isTransitioningAccess,
    loading,
    publicBrandingLoading,
    isSecretary,
    isSecretaryAccount,
    publicBrandingServerVerified,
    publicBrandingError,
    publicBrandingExists,
    publicBranding.viewerMode,
    publicBranding.viewerPasscodeConfigured,
    viewerPasscodeSubmitting,
    currentUser,
    checkedUnlockUid,
  ]);

  const viewerUnlocked = useMemo(() => {
    if (isTransitioningAccess || loading || publicBrandingLoading) return false;
    if (isSecretaryAccount || !isViewer) return true;
    if (!publicBrandingServerVerified || publicBrandingError || !publicBrandingExists) return false;
    if (publicBranding.viewerMode === 'open') return true;
    if (!publicBranding.viewerPasscodeConfigured) return false;
    if (!currentUser || !currentUser.isAnonymous) return false;
    if (checkedUnlockUid !== currentUser.uid) return false;
    if (!viewerUnlockRecord) return false;
    const expectedVersion = publicBranding.viewerPasscodeVersion || 1;
    const recordVersion = typeof viewerUnlockRecord.passcodeVersion === 'number'
      ? viewerUnlockRecord.passcodeVersion
      : 1;
    return (
      recordVersion === expectedVersion &&
      /^\d{6}$/.test(viewerUnlockRecord.code || '')
    );
  }, [
    isTransitioningAccess,
    loading,
    publicBrandingLoading,
    isSecretaryAccount,
    isViewer,
    publicBrandingServerVerified,
    publicBrandingError,
    publicBrandingExists,
    publicBranding.viewerMode,
    publicBranding.viewerPasscodeConfigured,
    publicBranding.viewerPasscodeVersion,
    currentUser,
    checkedUnlockUid,
    viewerUnlockRecord,
  ]);

  // Open mode only: play welcome once per browser session (passcode mode triggers welcome strictly after a newly submitted correct code)
  useEffect(() => {
    if (
      isTransitioningAccess ||
      loading ||
      publicBrandingLoading ||
      !publicBrandingServerVerified ||
      publicBrandingError ||
      !publicBrandingExists
    ) {
      return;
    }
    if (isSecretary || isSecretaryAccount) {
      setViewerWelcomePending(false);
      return;
    }
    if (publicBranding.viewerMode !== 'open') return;
    if (!isViewer || !viewerUnlocked) return;
    if (!readSessionFlag(SESSION_WELCOME_KEY)) {
      writeSessionFlag(SESSION_WELCOME_KEY, true);
      setViewerWelcomePending(true);
    }
  }, [
    isTransitioningAccess,
    loading,
    publicBrandingLoading,
    publicBrandingServerVerified,
    publicBrandingError,
    publicBrandingExists,
    publicBranding.viewerMode,
    isSecretary,
    isSecretaryAccount,
    isViewer,
    viewerUnlocked,
  ]);

  const isInitialSetup = useMemo(() => {
    return publicBrandingExists && publicBranding.initialAccountCreated === false;
  }, [publicBrandingExists, publicBranding.initialAccountCreated]);

  const dismissViewerWelcome = useCallback(() => {
    writeSessionFlag(SESSION_WELCOME_KEY, true);
    setViewerWelcomePending(false);
  }, []);

  const enterSecretaryWorkspace = useCallback(() => {
    if (!auth.currentUser || auth.currentUser.isAnonymous) return;
    writeSessionFlag(SESSION_WORKSPACE_KEY, true);
    setSecretaryWorkspaceActive(true);
    setViewerWelcomePending(false);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const login = async (u: string, p: string) => {
    setAuthError(null);
    if (!u.trim()) throw new Error('Please enter your username');
    if (!p) throw new Error('Please enter your password');

    const email = usernameToEmail(u);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, p);
      await cred.user.getIdToken(true);
      writeSessionFlag(SESSION_WORKSPACE_KEY, true);
      setSecretaryWorkspaceActive(true);
      setViewerWelcomePending(false);
      setRole(resolveUserRole(cred.user));
      setCurrentUser(cred.user);
      setLoading(false);
    } catch (err: any) {
      console.error('Login error:', err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        const msg = 'Incorrect username or password.';
        setAuthError(msg);
        throw new Error(msg);
      } else if (err.code === 'auth/too-many-requests') {
        const msg = 'Too many failed login attempts. Please try again later.';
        setAuthError(msg);
        throw new Error(msg);
      } else {
        const msg = err.message || 'Failed to sign in. Please check your credentials.';
        setAuthError(msg);
        throw new Error(msg);
      }
    }
  };

  const createInitialAccount = async (u: string, p: string) => {
    setAuthError(null);
    if (!u.trim()) throw new Error('Please choose a username');
    if (p.length < 6) throw new Error('Password must be at least 6 characters');

    const email = usernameToEmail(u);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, p);
      await cred.user.getIdToken(true);
      writeSessionFlag(SESSION_WORKSPACE_KEY, true);
      setSecretaryWorkspaceActive(true);
      setViewerWelcomePending(false);
      setRole(resolveUserRole(cred.user));
      setCurrentUser(cred.user);
      setLoading(false);

      const settingsRef = doc(db, 'settings', 'app');
      const existingSettingsSnap = await getDoc(settingsRef);
      if (!existingSettingsSnap.exists()) {
        const initialSettings: AppSettings = {
          churchName: publicBranding.churchName || 'Our Church',
          churchLogo: publicBranding.churchLogo || '',
          secretaryName: '',
          theme: DEFAULT_THEME_ID,
          colorScheme: DEFAULT_COLOR_SCHEME,
          accentColor: 'red',
          weekStartDay: 'sunday',
          timeFormat: '12h',
          initialAccountCreated: true,
          updatedAt: new Date().toISOString(),
        };
        await setDoc(settingsRef, initialSettings);
      } else {
        await setDoc(settingsRef, {
          initialAccountCreated: true,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
    } catch (err: any) {
      console.error('Create account error:', err);
      if (err.code === 'auth/email-already-in-use') {
        const msg = 'An account with this username already exists. Please log in.';
        setAuthError(msg);
        throw new Error(msg);
      } else {
        const msg = err.message || 'Failed to create secretary account.';
        setAuthError(msg);
        throw new Error(msg);
      }
    }
  };

  const ensureAnonymousSignIn = async (): Promise<User> => {
    if (auth.currentUser && auth.currentUser.isAnonymous) {
      try {
        await auth.currentUser.getIdToken();
      } catch {
        // Proceed with existing token if offline
      }
      return auth.currentUser;
    }
    if (anonSignInInFlightRef.current) {
      return anonSignInInFlightRef.current;
    }
    try {
      anonSignInInFlightRef.current = signInAnonymously(auth)
        .then(async (cred) => {
          await cred.user.getIdToken(true);
          setAnonymousAuthDisabled(false);
          return cred.user;
        })
        .finally(() => {
          anonSignInInFlightRef.current = null;
        });
      return await anonSignInInFlightRef.current;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/admin-only-operation' || code === 'auth/operation-not-allowed') {
        setAnonymousAuthDisabled(true);
        throw new Error('Anonymous sign-in is not enabled in Firebase Authentication yet. Please ask the secretary to enable the Anonymous sign-in provider in Firebase Console.');
      }
      throw new Error(err?.message || 'Unable to start viewer session.');
    }
  };

  const enterViewerOpen = async () => {
    setAuthError(null);
    try {
      const user = await ensureAnonymousSignIn();
      setRole('viewer');
      setCurrentUser(user);
      setLoading(false);
    } catch (err) {
      throw err;
    }
  };

  const writeViewerPasscodeUnlock = async (
    user: User,
    code: string,
    passcodeVersion: number
  ): Promise<ViewerUnlockRecord> => {
    const unlockPayload: ViewerUnlockRecord = {
      code,
      passcodeVersion,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'viewer_unlocks', user.uid), unlockPayload);
    return unlockPayload;
  };

  const enterViewerWithPasscode = async (rawCode: string) => {
    setAuthError(null);
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      throw new Error('Please enter all 6 digits.');
    }
    if (!publicBranding.viewerPasscodeConfigured) {
      throw new Error('A viewer passcode has not been set yet. Please contact the church secretary.');
    }

    setViewerPasscodeSubmitting(true);
    try {
      const user = await ensureAnonymousSignIn();
      let unlockPayload: ViewerUnlockRecord;
      try {
        unlockPayload = await writeViewerPasscodeUnlock(
          user,
          code,
          publicBranding.viewerPasscodeVersion || 1
        );
      } catch (err: any) {
        setCheckedUnlockUid(user.uid);
        const errCode = err?.code || '';
        if (errCode === 'permission-denied' || String(err?.message || '').toLowerCase().includes('permission')) {
          throw new Error('Wrong passcode. Please check the code and try again.');
        }
        throw new Error(err?.message || 'Unable to verify passcode.');
      }

      // Server confirmed the passcode write: unlock and play the welcome animation
      setViewerUnlockRecord(unlockPayload);
      setCheckedUnlockUid(user.uid);
      setViewerUnlockError(null);
      setViewerWelcomePending(true);
      setRole('viewer');
      setCurrentUser(user);
      setLoading(false);
    } finally {
      setViewerPasscodeSubmitting(false);
    }
  };

  const logout = async () => {
    transitioningAccessRef.current = true;
    setIsTransitioningAccess(true);
    setLoading(true);
    let logoutViewerMode: 'open' | 'passcode' | null = null;
    let logoutPasscode: string | null = null;
    let logoutPasscodeVersion = publicBranding.viewerPasscodeVersion || 1;
    try {
      const prevUser = auth.currentUser;
      const wasSecretary = Boolean(prevUser && !prevUser.isAnonymous);

      // Read authoritative viewer access settings in-memory before signing out (never persist to localStorage)
      if (wasSecretary) {
        let settingsMode: 'open' | 'passcode' | null = null;
        try {
          let appSnap;
          try {
            appSnap = await getDocFromServer(doc(db, 'settings', 'app'));
          } catch {
            appSnap = await getDoc(doc(db, 'settings', 'app'));
          }
          if (appSnap.exists()) {
            const appData = appSnap.data() as Partial<AppSettings>;
            if (appData.viewerMode === 'open' || appData.viewerMode === 'passcode') {
              settingsMode = appData.viewerMode;
            }
          }
        } catch {
          // Fall back gracefully
        }

        try {
          let cfgSnap;
          try {
            cfgSnap = await getDocFromServer(doc(db, 'viewer_settings', 'config'));
          } catch {
            cfgSnap = await getDoc(doc(db, 'viewer_settings', 'config'));
          }
          if (cfgSnap.exists()) {
            const cfg = cfgSnap.data() as Partial<ViewerSettings>;
            const cfgMode = cfg.mode === 'open' ? 'open' : 'passcode';
            logoutViewerMode = settingsMode ?? cfgMode;
            logoutPasscodeVersion = typeof cfg.passcodeVersion === 'number' ? cfg.passcodeVersion : 1;
            if (logoutViewerMode === 'passcode' && typeof cfg.passcode === 'string' && /^\d{6}$/.test(cfg.passcode)) {
              logoutPasscode = cfg.passcode;
            }
          } else if (settingsMode) {
            logoutViewerMode = settingsMode;
          }
        } catch {
          if (settingsMode) {
            logoutViewerMode = settingsMode;
          }
        }
      }

      authEventSeqRef.current++;
      writeSessionFlag(SESSION_WORKSPACE_KEY, false);
      writeSessionFlag(SESSION_WELCOME_KEY, true);
      setSecretaryWorkspaceActive(false);
      setViewerWelcomePending(false);
      setViewerPasscodeSubmitting(false);
      setViewerUnlockRecord(null);
      setCheckedUnlockUid(null);
      setViewerUnlockError(null);
      setAuthError(null);
      setAnonymousAuthDisabled(false);
      setPublicBrandingServerVerified(false);
      setPublicBrandingError(null);
      setPublicBrandingLoading(true);

      if (typeof window !== 'undefined') {
        try {
          const cleanUrl = `${window.location.pathname || '/'}${window.location.search || ''}#/`;
          if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== cleanUrl) {
            window.history.replaceState(null, '', cleanUrl);
          }
        } catch {
          // Ignore history errors cleanly
        }
      }

      await signOut(auth);

      let latestBrandingMode: 'open' | 'passcode' | null = null;
      try {
        const brandSnap = await getDocFromServer(doc(db, 'public_branding', 'app'));
        applyBrandingSnapshot(brandSnap.exists(), brandSnap.data() as Partial<PublicBranding> | undefined, true);
        if (brandSnap.exists()) {
          const rawBrand = brandSnap.data() as Partial<PublicBranding>;
          latestBrandingMode = rawBrand.viewerMode === 'open' ? 'open' : 'passcode';
          if (typeof rawBrand.viewerPasscodeVersion === 'number' && !logoutPasscode) {
            logoutPasscodeVersion = rawBrand.viewerPasscodeVersion;
          }
        }
      } catch (err: any) {
        setPublicBrandingServerVerified(false);
        setPublicBrandingError(err?.code || err?.message || 'Unable to verify public_branding/app from server');
        setPublicBrandingLoading(false);
      }

      const resolvedMode = logoutViewerMode ?? latestBrandingMode;

      try {
        const anonUser = await ensureAnonymousSignIn();
        if (resolvedMode === 'passcode') {
          if (logoutPasscode) {
            try {
              const unlockPayload = await writeViewerPasscodeUnlock(
                anonUser,
                logoutPasscode,
                logoutPasscodeVersion
              );
              setViewerUnlockRecord(unlockPayload);
              setViewerUnlockError(null);
              setCheckedUnlockUid(anonUser.uid);
            } catch {
              // Last resort: fall back to the code screen only when server verified passcode mode
              setViewerUnlockRecord(null);
              setCheckedUnlockUid(anonUser.uid);
            }
          } else {
            try {
              const snap = await getDocFromServer(doc(db, 'viewer_unlocks', anonUser.uid));
              setViewerUnlockRecord(snap.exists() ? (snap.data() as ViewerUnlockRecord) : null);
            } catch {
              setViewerUnlockRecord(null);
            }
            setCheckedUnlockUid(anonUser.uid);
          }
        }
        setRole('viewer');
        setCurrentUser(anonUser);
      } catch {
        setCheckedUnlockUid(null);
        setRole('viewer');
        setCurrentUser(null);
      }
      setLoading(false);
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      logoutPasscode = null;
      transitioningAccessRef.current = false;
      setIsTransitioningAccess(false);
    }
  };

  const recheckAuth = useCallback(async () => {
    setAuthError(null);
    setPublicBrandingError(null);
    setViewerUnlockError(null);
    setPublicBrandingLoading(true);
    setPublicBrandingServerVerified(false);
    try {
      let latestMode: 'open' | 'passcode' | null = null;
      try {
        const brandSnap = await getDocFromServer(doc(db, 'public_branding', 'app'));
        applyBrandingSnapshot(brandSnap.exists(), brandSnap.data() as Partial<PublicBranding> | undefined, true);
        if (brandSnap.exists()) {
          const rawBrand = brandSnap.data() as Partial<PublicBranding>;
          latestMode = rawBrand.viewerMode === 'open' ? 'open' : 'passcode';
        }
      } catch (err: any) {
        setPublicBrandingServerVerified(false);
        setPublicBrandingError(err?.code || err?.message || 'Unable to read public_branding/app');
        setPublicBrandingLoading(false);
      }

      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true);
        const resolved = resolveUserRole(auth.currentUser);
        setRole(resolved);
        setCurrentUser(auth.currentUser);

        if (auth.currentUser.isAnonymous && latestMode === 'passcode') {
          try {
            const snap = await getDocFromServer(doc(db, 'viewer_unlocks', auth.currentUser.uid));
            setViewerUnlockRecord(snap.exists() ? (snap.data() as ViewerUnlockRecord) : null);
          } catch (err: any) {
            setViewerUnlockError(err?.code || err?.message || 'Unable to check viewer_unlocks');
          } finally {
            setCheckedUnlockUid(auth.currentUser.uid);
          }
        }
      }
    } catch (err: any) {
      console.warn('Auth recheck warning:', err);
    } finally {
      setLoading(false);
      setAuthEpoch(e => e + 1);
    }
  }, [applyBrandingSnapshot]);

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser || auth.currentUser.isAnonymous) throw new Error('Not logged in as secretary');
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters');
    try {
      await fbUpdatePassword(auth.currentUser, newPassword);
    } catch (err: any) {
      console.error('Change password error:', err);
      if (err.code === 'auth/requires-recent-login') {
        throw new Error('For security, please log out and log in again before changing your password.');
      }
      throw new Error(err.message || 'Failed to change password');
    }
  };

  const value: AuthContextType = {
    currentUser,
    role,
    isSecretary,
    isSecretaryAccount,
    isViewer,
    username: isViewer ? 'Viewer' : emailToUsername(currentUser?.email),
    loading: loading || isTransitioningAccess,
    isInitialSetup,
    publicBranding,
    publicBrandingLoading,
    publicBrandingServerVerified,
    publicBrandingExists,
    publicBrandingError,
    loginBackground,
    viewerUnlocked,
    viewerUnlockChecking,
    viewerPasscodeSubmitting,
    viewerUnlockError,
    anonymousAuthDisabled,
    viewerWelcomePending,
    dismissViewerWelcome,
    enterSecretaryWorkspace,
    login,
    createInitialAccount,
    enterViewerOpen,
    enterViewerWithPasscode,
    logout,
    recheckAuth,
    changePassword,
    authError,
    clearAuthError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
