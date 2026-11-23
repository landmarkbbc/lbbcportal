import React, { useState, useRef, useEffect } from 'react';
import {
  Church,
  Upload,
  Trash2,
  Check,
  Lock,
  LogOut,
  Calendar,
  Clock,
  Sparkles,
  Palette,
  AlertCircle,
  CheckCircle2,
  Facebook,
  MessageCircle,
  Image as ImageIcon,
  BookOpen,
  RefreshCw,
  Sun,
  Moon,
  HeartHandshake
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  compressImage,
  compressBannerImage,
  compressPastorsHeartImage,
  compressLoginBackgroundImage
} from '../lib/imageCompressor';
import {
  HOME_HERO_TITLE_MAX,
  clampHeroBrightness,
  normalizeHomeHeroTitle,
  normalizePastorsHeartFocus
} from '../lib/brandingCache';
import { validateLessonsDriveFolderUrl } from '../lib/portalLessons';
import {
  THEME_CATALOGUE,
  ACCENT_CATALOGUE,
  normalizeAppearance
} from '../lib/themes';
import {
  ColorScheme,
  ThemeBase,
  AccentColor,
  WeekStartDay,
  TimeFormat,
  ClockStyle,
  ClockColor,
  IdleTimeoutMinutes,
  PastorsHeartImageFocus
} from '../types';
import { Spinner } from '../components/LoadingIndicator';
import { CollapsibleSettingsCard } from '../components/CollapsibleSettingsCard';
import { DataBackupSection } from '../components/DataBackupSection';
import { ViewerAccessSettingsSection } from '../components/ViewerAccessSettingsSection';

const SETTINGS_SECTION_IDS = [
  'church-identity',
  'appearance',
  'regional',
  'secretary-security',
  'idle-logout',
  'viewer-access',
  'data-backup',
] as const;

type SettingsSectionId = typeof SETTINGS_SECTION_IDS[number];

const SETTINGS_SECTIONS_STORAGE_KEY = 'lbbc_settings_open_sections_v1';
const SETTINGS_SECTIONS_VERSION_KEY = 'lbbc_settings_open_sections_version';
const SETTINGS_SECTIONS_VERSION = '2';

const PASTORS_HEART_FOCUS_OPTIONS: { value: PastorsHeartImageFocus; label: string; objectClass: string }[] = [
  { value: 'top', label: 'Top', objectClass: 'object-top' },
  { value: 'center', label: 'Center', objectClass: 'object-center' },
  { value: 'bottom', label: 'Bottom', objectClass: 'object-bottom' },
];

function readOpenSectionsFromStorage(): Record<SettingsSectionId, boolean> {
  const defaults: Record<SettingsSectionId, boolean> = {
    'church-identity': false,
    'appearance': false,
    'regional': false,
    'secretary-security': false,
    'idle-logout': false,
    'viewer-access': false,
    'data-backup': false,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const version = window.localStorage.getItem(SETTINGS_SECTIONS_VERSION_KEY);
    if (version !== SETTINGS_SECTIONS_VERSION) {
      window.localStorage.removeItem(SETTINGS_SECTIONS_STORAGE_KEY);
      window.localStorage.setItem(SETTINGS_SECTIONS_VERSION_KEY, SETTINGS_SECTIONS_VERSION);
      return defaults;
    }
    const raw = window.localStorage.getItem(SETTINGS_SECTIONS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults;
    for (const id of SETTINGS_SECTION_IDS) {
      if (typeof parsed[id] === 'boolean') {
        defaults[id] = parsed[id];
      }
    }
    return defaults;
  } catch {
    return defaults;
  }
}

function saveOpenSectionsToStorage(next: Record<SettingsSectionId, boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_SECTIONS_VERSION_KEY, SETTINGS_SECTIONS_VERSION);
    window.localStorage.setItem(SETTINGS_SECTIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}

const IDLE_TIMEOUT_OPTIONS: { value: IdleTimeoutMinutes; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '60 min' },
  { value: 120, label: '120 min' },
];

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    bannerImage,
    updateBannerImage,
    lessonsBannerImage,
    updateLessonsBannerImage,
    pastorsHeartImage,
    updatePastorsHeartImage,
    loginBackground,
    updateLoginBackground,
    viewerSettings,
    updateViewerSettings,
    syncPublicBrandingIfNeeded,
  } = useData();
  const { logout, changePassword, username } = useAuth();

  useEffect(() => {
    void syncPublicBrandingIfNeeded();
  }, [syncPublicBrandingIfNeeded]);

  const [openSections, setOpenSections] = useState<Record<SettingsSectionId, boolean>>(() =>
    readOpenSectionsFromStorage()
  );

  const toggleSection = (id: SettingsSectionId) => {
    setOpenSections((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveOpenSectionsToStorage(next);
      return next;
    });
  };

  const setAllSectionsOpen = (open: boolean) => {
    setOpenSections(() => {
      const next = {
        'church-identity': open,
        'appearance': open,
        'regional': open,
        'secretary-security': open,
        'idle-logout': open,
        'viewer-access': open,
        'data-backup': open,
      };
      saveOpenSectionsToStorage(next);
      return next;
    });
  };

  // Idle timeout settings local state
  const [savingIdleSettings, setSavingIdleSettings] = useState(false);
  const [idleSavedMsg, setIdleSavedMsg] = useState<string | null>(null);

  const [churchNameInput, setChurchNameInput] = useState(settings.churchName);
  const [secretaryNameInput, setSecretaryNameInput] = useState(settings.secretaryName || '');
  const [facebookInput, setFacebookInput] = useState(settings.facebookLink || '');
  const [facebookError, setFacebookError] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);
  const savedHeroBrightness = clampHeroBrightness(settings.heroBrightness);
  const [heroBrightnessDraft, setHeroBrightnessDraft] = useState<number>(savedHeroBrightness);

  const [lessonsBannerUploading, setLessonsBannerUploading] = useState(false);
  const [lessonsBannerError, setLessonsBannerError] = useState<string | null>(null);
  const lessonsBannerFileInputRef = useRef<HTMLInputElement>(null);
  const savedLessonsHeroBrightness = clampHeroBrightness(settings.lessonsHeroBrightness);
  const [lessonsHeroBrightnessDraft, setLessonsHeroBrightnessDraft] = useState<number>(savedLessonsHeroBrightness);
  const [lessonsDriveFolderInput, setLessonsDriveFolderInput] = useState(settings.lessonsDriveFolderLink || '');
  const [lessonsDriveFolderError, setLessonsDriveFolderError] = useState<string | null>(null);

  const [pastorsHeartUploading, setPastorsHeartUploading] = useState(false);
  const [pastorsHeartError, setPastorsHeartError] = useState<string | null>(null);
  const pastorsHeartFileInputRef = useRef<HTMLInputElement>(null);

  const [loginBgUploading, setLoginBgUploading] = useState(false);
  const [loginBgError, setLoginBgError] = useState<string | null>(null);
  const loginBgFileInputRef = useRef<HTMLInputElement>(null);
  const [dimmingDraft, setDimmingDraft] = useState<number>(loginBackground.dimming);

  const [messengerInput, setMessengerInput] = useState(settings.messengerChatLink || '');
  const [messengerError, setMessengerError] = useState<string | null>(null);

  const [aiStudioInput, setAiStudioInput] = useState(settings.aiStudioLink || '');
  const [aiStudioError, setAiStudioError] = useState<string | null>(null);

  const [homeHeroTitleInput, setHomeHeroTitleInput] = useState(settings.homeHeroTitle || '');
  const [homeWelcomeLineInput, setHomeWelcomeLineInput] = useState(settings.homeWelcomeLine || '');
  const [homeIntroTextInput, setHomeIntroTextInput] = useState(settings.homeIntroText || '');

  useEffect(() => {
    setChurchNameInput(settings.churchName);
  }, [settings.churchName]);

  useEffect(() => {
    setSecretaryNameInput(settings.secretaryName || '');
  }, [settings.secretaryName]);

  useEffect(() => {
    setFacebookInput(settings.facebookLink || '');
  }, [settings.facebookLink]);

  useEffect(() => {
    setMessengerInput(settings.messengerChatLink || '');
  }, [settings.messengerChatLink]);

  useEffect(() => {
    setAiStudioInput(settings.aiStudioLink || '');
  }, [settings.aiStudioLink]);

  useEffect(() => {
    setHomeHeroTitleInput(settings.homeHeroTitle || '');
  }, [settings.homeHeroTitle]);

  useEffect(() => {
    setHomeWelcomeLineInput(settings.homeWelcomeLine || '');
  }, [settings.homeWelcomeLine]);

  useEffect(() => {
    setHomeIntroTextInput(settings.homeIntroText || '');
  }, [settings.homeIntroText]);

  useEffect(() => {
    setDimmingDraft(loginBackground.dimming);
  }, [loginBackground.dimming]);

  useEffect(() => {
    setHeroBrightnessDraft(clampHeroBrightness(settings.heroBrightness));
  }, [settings.heroBrightness]);

  useEffect(() => {
    setLessonsHeroBrightnessDraft(clampHeroBrightness(settings.lessonsHeroBrightness));
  }, [settings.lessonsHeroBrightness]);

  useEffect(() => {
    setLessonsDriveFolderInput(settings.lessonsDriveFolderLink || '');
  }, [settings.lessonsDriveFolderLink]);

  // Facebook link validation and save
  const handleFacebookBlur = () => {
    const trimmed = facebookInput.trim();
    if (!trimmed) {
      setFacebookError(null);
      if (settings.facebookLink) {
        updateSettings({ facebookLink: '' });
      }
      return;
    }

    let normalized = trimmed;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }

    try {
      const url = new URL(normalized);
      if (!url.hostname || !url.hostname.includes('.')) {
        setFacebookError('Please enter a valid web address (e.g. facebook.com/yourchurch)');
        return;
      }
      setFacebookError(null);
      setFacebookInput(normalized);
      if (normalized !== settings.facebookLink) {
        updateSettings({ facebookLink: normalized });
      }
    } catch {
      setFacebookError('Please enter a valid web address');
    }
  };

  // Messenger group chat link validation and save
  const handleMessengerBlur = () => {
    const trimmed = messengerInput.trim();
    if (!trimmed) {
      setMessengerError(null);
      if (settings.messengerChatLink) {
        updateSettings({ messengerChatLink: '' });
      }
      return;
    }

    let normalized = trimmed;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }

    try {
      const url = new URL(normalized);
      if (!url.hostname || !url.hostname.includes('.')) {
        setMessengerError('Please enter a valid web address (e.g. m.me/group or messenger.com)');
        return;
      }
      setMessengerError(null);
      setMessengerInput(normalized);
      if (normalized !== settings.messengerChatLink) {
        updateSettings({ messengerChatLink: normalized });
      }
    } catch {
      setMessengerError('Please enter a valid web address');
    }
  };

  // Google AI Studio link validation and save (must start with http:// or https://)
  const handleAiStudioBlur = () => {
    const trimmed = aiStudioInput.trim();
    if (!trimmed) {
      setAiStudioError(null);
      if (settings.aiStudioLink) {
        updateSettings({ aiStudioLink: '' });
      }
      return;
    }

    if (!/^https?:\/\//i.test(trimmed)) {
      setAiStudioError('Link must start with http:// or https://');
      return;
    }

    try {
      const url = new URL(trimmed);
      if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || !url.hostname.includes('.')) {
        setAiStudioError('Please enter a valid link starting with http:// or https://');
        return;
      }
      setAiStudioError(null);
      setAiStudioInput(trimmed);
      if (trimmed !== settings.aiStudioLink) {
        updateSettings({ aiStudioLink: trimmed });
      }
    } catch {
      setAiStudioError('Please enter a valid link starting with http:// or https://');
    }
  };

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  // Name save
  const handleNameBlur = () => {
    if (churchNameInput.trim() && churchNameInput !== settings.churchName) {
      updateSettings({ churchName: churchNameInput.trim() });
    }
  };

  const handleSaveSecretaryName = () => {
    const trimmed = secretaryNameInput.trim();
    if (trimmed !== secretaryNameInput) {
      setSecretaryNameInput(trimmed);
    }
    if (trimmed !== (settings.secretaryName || '')) {
      updateSettings({ secretaryName: trimmed });
    }
  };

  const handleHomeHeroTitleBlur = () => {
    const normalized = normalizeHomeHeroTitle(homeHeroTitleInput);
    if (normalized !== homeHeroTitleInput) {
      setHomeHeroTitleInput(normalized);
    }
    if (normalized !== normalizeHomeHeroTitle(settings.homeHeroTitle)) {
      updateSettings({ homeHeroTitle: normalized });
    }
  };

  const handleHomeWelcomeBlur = () => {
    const trimmed = homeWelcomeLineInput.trim();
    if (trimmed !== homeWelcomeLineInput) {
      setHomeWelcomeLineInput(trimmed);
    }
    if (trimmed !== (settings.homeWelcomeLine || '')) {
      updateSettings({ homeWelcomeLine: trimmed });
    }
  };

  const handleHomeIntroBlur = () => {
    const trimmed = homeIntroTextInput.trim();
    if (trimmed !== homeIntroTextInput) {
      setHomeIntroTextInput(trimmed);
    }
    if (trimmed !== (settings.homeIntroText || '')) {
      updateSettings({ homeIntroText: trimmed });
    }
  };

  // Logo upload
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLogoUploading(true);
    try {
      const compressedDataUrl = await compressImage(file, 256, 0.85);
      await updateSettings({ churchLogo: compressedDataUrl });
    } catch (err) {
      console.error('Failed to compress/save logo:', err);
    } finally {
      setLogoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    await updateSettings({ churchLogo: '' });
  };

  // Banner upload (compresses up to 1600px, 0.75 quality, under ~600KB, stored in separate Firestore doc settings/banner)
  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBannerUploading(true);
    setBannerError(null);
    try {
      const { dataUrl, sizeKb, isTooLarge } = await compressBannerImage(file);
      if (isTooLarge) {
        setBannerError(`Image is still too large (${sizeKb} KB after compression). Please select a photo under 600 KB.`);
        return;
      }
      await updateBannerImage(dataUrl);
    } catch (err) {
      console.error('Failed to compress/save banner:', err);
      setBannerError('Failed to process image. Please try another image.');
    } finally {
      setBannerUploading(false);
      if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    }
  };

  const handleRemoveBanner = async () => {
    setBannerError(null);
    await updateBannerImage('');
  };

  const commitHeroBrightness = async (nextBrightness: number) => {
    const clamped = clampHeroBrightness(nextBrightness);
    setHeroBrightnessDraft(clamped);
    if (clamped !== savedHeroBrightness) {
      await updateSettings({ heroBrightness: clamped });
    }
  };

  const handleResetHeroBrightness = async () => {
    setHeroBrightnessDraft(100);
    if (settings.heroBrightness !== 100) {
      await updateSettings({ heroBrightness: 100 });
    }
  };

  // Lessons hero image upload/replace/remove (stored & compressed identically to Home Banner)
  const handleLessonsBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLessonsBannerUploading(true);
    setLessonsBannerError(null);
    try {
      const { dataUrl, sizeKb, isTooLarge } = await compressBannerImage(file);
      if (isTooLarge) {
        setLessonsBannerError(`Image is still too large (${sizeKb} KB after compression). Please select a photo under 600 KB.`);
        return;
      }
      await updateLessonsBannerImage(dataUrl);
    } catch (err) {
      console.error('Failed to compress/save lessons banner:', err);
      setLessonsBannerError('Failed to process image. Please try another image.');
    } finally {
      setLessonsBannerUploading(false);
      if (lessonsBannerFileInputRef.current) lessonsBannerFileInputRef.current.value = '';
    }
  };

  const handleRemoveLessonsBanner = async () => {
    setLessonsBannerError(null);
    await updateLessonsBannerImage('');
  };

  const commitLessonsHeroBrightness = async (nextBrightness: number) => {
    const clamped = clampHeroBrightness(nextBrightness);
    setLessonsHeroBrightnessDraft(clamped);
    if (clamped !== savedLessonsHeroBrightness) {
      await updateSettings({ lessonsHeroBrightness: clamped });
    }
  };

  const handleResetLessonsHeroBrightness = async () => {
    setLessonsHeroBrightnessDraft(100);
    if (settings.lessonsHeroBrightness !== 100 && settings.lessonsHeroBrightness !== undefined) {
      await updateSettings({ lessonsHeroBrightness: 100 });
    }
  };

  const handleLessonsDriveFolderBlur = () => {
    const result = validateLessonsDriveFolderUrl(lessonsDriveFolderInput);
    if (!result.valid) {
      setLessonsDriveFolderError(
        result.error || 'Please enter a valid Google Drive link starting with https://drive.google.com/.'
      );
      return;
    }
    setLessonsDriveFolderError(null);
    setLessonsDriveFolderInput(result.normalized);
    if (result.normalized !== (settings.lessonsDriveFolderLink || '')) {
      updateSettings({ lessonsDriveFolderLink: result.normalized });
    }
  };

  // Pastor's Heart image upload/replace/remove (max 1200px longest side, under 600 KB)
  const handlePastorsHeartUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPastorsHeartUploading(true);
    setPastorsHeartError(null);
    try {
      const { dataUrl, sizeKb, isTooLarge } = await compressPastorsHeartImage(file);
      if (isTooLarge) {
        setPastorsHeartError(`Image is still too large (${sizeKb} KB after compression). Please select a photo under 600 KB.`);
        return;
      }
      await updatePastorsHeartImage(dataUrl);
    } catch (err) {
      console.error("Failed to compress/save Pastor's Heart image:", err);
      setPastorsHeartError('Failed to process image. Please try another image.');
    } finally {
      setPastorsHeartUploading(false);
      if (pastorsHeartFileInputRef.current) pastorsHeartFileInputRef.current.value = '';
    }
  };

  const handleRemovePastorsHeart = async () => {
    setPastorsHeartError(null);
    await updatePastorsHeartImage('');
  };

  // Login screen background upload (max 1920px, JPEG ~0.8, target <600KB, refuse >800KB)
  const handleLoginBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (file.type && !allowedTypes.includes(file.type)) {
      setLoginBgError('Please choose a JPG, PNG, or WebP image.');
      if (loginBgFileInputRef.current) loginBgFileInputRef.current.value = '';
      return;
    }

    setLoginBgUploading(true);
    setLoginBgError(null);
    try {
      const { dataUrl, width, height, sizeKb, isTooLarge } = await compressLoginBackgroundImage(file);
      if (isTooLarge) {
        setLoginBgError(
          `Image is still ${sizeKb} KB after compression (maximum is about 800 KB). Please select a smaller or simpler image.`
        );
        return;
      }
      await updateLoginBackground({
        imageData: dataUrl,
        width,
        height,
        dimming: dimmingDraft,
      });
    } catch (err) {
      console.error('Failed to compress/save login background:', err);
      setLoginBgError('Could not process that image. Please try another JPG, PNG, or WebP photo.');
    } finally {
      setLoginBgUploading(false);
      if (loginBgFileInputRef.current) loginBgFileInputRef.current.value = '';
    }
  };

  const handleRemoveLoginBg = async () => {
    setLoginBgError(null);
    await updateLoginBackground({ imageData: '', width: 0, height: 0 });
  };

  const handleUseDefaultLoginBg = async () => {
    setLoginBgError(null);
    setDimmingDraft(20);
    await updateLoginBackground({ imageData: '', width: 0, height: 0, dimming: 20 });
  };

  const commitLoginDimming = async (nextDimming: number) => {
    const clamped = Math.max(0, Math.min(60, Math.round(nextDimming)));
    setDimmingDraft(clamped);
    if (clamped !== loginBackground.dimming) {
      await updateLoginBackground({ dimming: clamped });
    }
  };

  // Password update
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters long');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match');
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword(newPassword);
      setPasswordSuccess('Password successfully updated!');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      setPasswordError(err.message || 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const activeAppearance = normalizeAppearance(settings.theme, settings.colorScheme);
  const totalAppearanceCombinations = THEME_CATALOGUE.length * 2 * ACCENT_CATALOGUE.length;
  const activePastorsHeartFocus = normalizePastorsHeartFocus(settings.pastorsHeartImageFocus);
  const activePastorsHeartObjectClass =
    PASTORS_HEART_FOCUS_OPTIONS.find((opt) => opt.value === activePastorsHeartFocus)?.objectClass || 'object-center';
  const allCollapsed = SETTINGS_SECTION_IDS.every((id) => !openSections[id]);
  const allExpanded = SETTINGS_SECTION_IDS.every((id) => openSections[id]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 motion-page-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-main">App Settings</h1>
          <p className="text-sm text-sec mt-1">
            Customize church identity, theme appearance, regional scheduling, and security credentials.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs shrink-0">
          <button
            type="button"
            disabled={allCollapsed}
            onClick={() => setAllSectionsOpen(false)}
            className="font-medium text-accent hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-default py-1"
          >
            Collapse all
          </button>
          <span className="text-subtle select-none" aria-hidden="true">|</span>
          <button
            type="button"
            disabled={allExpanded}
            onClick={() => setAllSectionsOpen(true)}
            className="font-medium text-accent hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-default py-1"
          >
            Expand all
          </button>
        </div>
      </div>

      {/* Church Identity Section */}
      <CollapsibleSettingsCard
        id="church-identity"
        title="Church Identity"
        icon={<Church className="w-4 h-4 text-accent" />}
        isOpen={openSections['church-identity']}
        onToggle={() => toggleSection('church-identity')}
      >

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Church Name
            </label>
            <input
              type="text"
              value={churchNameInput}
              onChange={(e) => setChurchNameInput(e.target.value)}
              onBlur={handleNameBlur}
              placeholder="e.g. Grace Fellowship Church"
              className="w-full px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
            <span className="text-xs text-mut mt-1.5 block">
              Displayed in the navigation header, welcome banner, and printed rosters.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Church Logo
            </label>
            <div className="flex items-center gap-4">
              {settings.churchLogo ? (
                <div className="relative group">
                  <img
                    src={settings.churchLogo}
                    alt="Church Logo"
                    className="w-16 h-16 rounded-xl object-contain border border-subtle bg-subtle p-1"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="absolute -top-2 -right-2 p-1 rounded-full bg-red-600 text-white shadow-xs hover:bg-red-700 transition-colors"
                    title="Remove logo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="w-16 h-16 rounded-xl border border-dashed border-subtle bg-subtle flex items-center justify-center text-mut">
                  <Church className="w-7 h-7" />
                </div>
              )}

              <div className="flex-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleLogoUpload}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={logoUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {logoUploading ? (
                    <>
                      <Spinner size="xs" variant="accent" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-accent" />
                      <span>Upload Logo Image</span>
                    </>
                  )}
                </button>
                <span className="text-[11px] text-mut block mt-1">
                  PNG or JPEG. Automatically resized and compressed before saving.
                </span>
              </div>
            </div>
          </div>

          {/* Facebook link field */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle">
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Facebook className="w-3.5 h-3.5 text-accent" />
              <span>Facebook page / profile link</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={facebookInput}
                onChange={(e) => {
                  setFacebookInput(e.target.value);
                  if (facebookError) setFacebookError(null);
                }}
                onBlur={handleFacebookBlur}
                placeholder="e.g. facebook.com/FirstCommunityChurch"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-field text-main text-sm focus:outline-none focus:ring-2 ${
                  facebookError
                    ? 'border-red-500 focus:ring-red-400/40 focus:border-red-500'
                    : 'border-subtle focus:ring-accent/40 focus:border-accent'
                }`}
              />
              {facebookInput && (
                <button
                  type="button"
                  onClick={() => {
                    setFacebookInput('');
                    setFacebookError(null);
                    updateSettings({ facebookLink: '' });
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-main px-2 py-1 rounded bg-subtle/50 hover:bg-subtle transition-colors cursor-pointer"
                  title="Clear Facebook link"
                >
                  Clear
                </button>
              )}
            </div>
            {facebookError ? (
              <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{facebookError}</span>
              </p>
            ) : (
              <span className="text-xs text-mut mt-1.5 block">
                Direct link to your church's Facebook page or group. Opens from the Home page banner.
              </span>
            )}
          </div>

          {/* Messenger group chat link field */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle">
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-accent" />
              <span>Messenger group chat link</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={messengerInput}
                onChange={(e) => {
                  setMessengerInput(e.target.value);
                  if (messengerError) setMessengerError(null);
                }}
                onBlur={handleMessengerBlur}
                placeholder="e.g. m.me/yourgroup or https://www.messenger.com/t/..."
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-field text-main text-sm focus:outline-none focus:ring-2 ${
                  messengerError
                    ? 'border-red-500 focus:ring-red-400/40 focus:border-red-500'
                    : 'border-subtle focus:ring-accent/40 focus:border-accent'
                }`}
              />
              {messengerInput && (
                <button
                  type="button"
                  onClick={() => {
                    setMessengerInput('');
                    setMessengerError(null);
                    updateSettings({ messengerChatLink: '' });
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-main px-2 py-1 rounded bg-subtle/50 hover:bg-subtle transition-colors cursor-pointer"
                  title="Clear Messenger link"
                >
                  Clear
                </button>
              )}
            </div>
            {messengerError ? (
              <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{messengerError}</span>
              </p>
            ) : (
              <span className="text-xs text-mut mt-1.5 block">
                Link to your church or ministry Messenger group chat. Used by the "Copy and open Messenger" button in reminders.
              </span>
            )}
          </div>

          {/* Google AI Studio link field */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle">
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Google AI Studio link</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={aiStudioInput}
                onChange={(e) => {
                  setAiStudioInput(e.target.value);
                  if (aiStudioError) setAiStudioError(null);
                }}
                onBlur={handleAiStudioBlur}
                placeholder="https://aistudio.google.com/..."
                className={`w-full px-3.5 py-2.5 pr-16 rounded-xl border bg-field text-main text-sm focus:outline-none focus:ring-2 ${
                  aiStudioError
                    ? 'border-red-500 focus:ring-red-400/40 focus:border-red-500'
                    : 'border-subtle focus:ring-accent/40 focus:border-accent'
                }`}
              />
              {aiStudioInput && (
                <button
                  type="button"
                  onClick={() => {
                    setAiStudioInput('');
                    setAiStudioError(null);
                    updateSettings({ aiStudioLink: '' });
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-main px-2 py-1 rounded bg-subtle/50 hover:bg-subtle transition-colors cursor-pointer"
                  title="Clear Google AI Studio link"
                >
                  Clear
                </button>
              )}
            </div>
            {aiStudioError ? (
              <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{aiStudioError}</span>
              </p>
            ) : (
              <span className="text-xs text-mut mt-1.5 block">
                Link to this app in Google AI Studio. Used by the header icon and the AI notice. Visible to the Secretary only.
              </span>
            )}
          </div>

          {/* Home Banner Image field */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-accent" />
                <span>Home Banner Image</span>
              </label>
              {bannerImage && (
                <button
                  type="button"
                  onClick={handleRemoveBanner}
                  className="text-xs text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Image</span>
                </button>
              )}
            </div>

            {/* Banner Preview */}
            <div className="relative overflow-hidden rounded-2xl border border-subtle h-36 sm:h-44 w-full bg-subtle flex items-center justify-center">
              {bannerImage ? (
                <>
                  <img
                    src={bannerImage}
                    alt="Home Banner Preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    style={{ filter: `brightness(${heroBrightnessDraft}%)` }}
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center pointer-events-none">
                    <span
                      className="text-white text-base sm:text-lg font-bold tracking-tight line-clamp-1"
                      style={{
                        textShadow: '0 2px 16px rgba(0, 0, 0, 0.55), 0 1px 4px rgba(0, 0, 0, 0.45)',
                      }}
                    >
                      {normalizeHomeHeroTitle(settings.homeHeroTitle) || settings.churchName || 'Our Church'}
                    </span>
                    <span
                      className="text-white/95 text-xs mt-0.5 line-clamp-1"
                      style={{
                        textShadow: '0 1px 12px rgba(0, 0, 0, 0.55), 0 1px 3px rgba(0, 0, 0, 0.45)',
                      }}
                    >
                      {(settings.homeWelcomeLine || '').trim() || `Welcome to ${settings.churchName || 'Our Church'}`}
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 left-3 pointer-events-none">
                    <span className="text-white text-[11px] font-semibold px-2 py-0.5 rounded bg-black/55 backdrop-blur-xs">
                      Live Hero Preview · {heroBrightnessDraft}%
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-main text-center relative bg-surface">
                  <div className="absolute inset-0 bg-accent-tint-strong pointer-events-none" />
                  <div className="relative z-10 flex flex-col items-center">
                    <ImageIcon className="w-8 h-8 opacity-60 mb-2 text-accent" />
                    <span className="text-sm font-semibold">No custom banner image set</span>
                    <span className="text-xs text-sec mt-0.5">
                      The Home dashboard will display a plain accent-tinted banner
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <input
                type="file"
                ref={bannerFileInputRef}
                onChange={handleBannerUpload}
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
              />
              <button
                type="button"
                disabled={bannerUploading}
                onClick={() => bannerFileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                {bannerUploading ? (
                  <>
                    <Spinner size="xs" variant="accent" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5 text-accent" />
                    <span>Upload Banner Image</span>
                  </>
                )}
              </button>
              <span className="text-[11px] text-mut">
                Stored in its own document. Automatically compressed (max 1600px wide, ~0.75 JPEG, under 600 KB).
              </span>
            </div>

            {/* Hero Image Brightness Slider (30% to 130% in 5% steps, default 100%) */}
            <div className="max-w-md space-y-1.5 pt-2">
              <div className="flex items-center justify-between gap-3 text-xs">
                <label htmlFor="hero-image-brightness" className="font-semibold text-main">
                  Hero image brightness
                </label>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-semibold text-sec tabular-nums">{heroBrightnessDraft}%</span>
                  <button
                    type="button"
                    onClick={handleResetHeroBrightness}
                    disabled={heroBrightnessDraft === 100 && savedHeroBrightness === 100}
                    className="text-xs font-medium text-accent hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-default"
                  >
                    Reset to 100%
                  </button>
                </div>
              </div>
              <input
                id="hero-image-brightness"
                type="range"
                min={30}
                max={130}
                step={5}
                value={heroBrightnessDraft}
                onChange={(e) => setHeroBrightnessDraft(clampHeroBrightness(Number(e.target.value)))}
                onPointerUp={(e) => commitHeroBrightness(Number((e.target as HTMLInputElement).value))}
                onKeyUp={(e) => commitHeroBrightness(Number((e.target as HTMLInputElement).value))}
                onBlur={(e) => commitHeroBrightness(Number((e.target as HTMLInputElement).value))}
                className="w-full accent-[var(--accent-base)] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] text-mut">
                <span>30% (Darker)</span>
                <span>100% (Original)</span>
                <span>130% (Brighter)</span>
              </div>
              <p className="text-[11px] text-mut">
                Adjusts the Viewer Home hero photo brightness only; hero text stays at full clarity.
              </p>
            </div>

            {bannerError && (
              <p className="text-xs text-red-500 flex items-center gap-1.5 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{bannerError}</span>
              </p>
            )}
          </div>

          {/* Lessons Hero Image, Brightness & Drive Folder Link */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-accent" />
                  <span>Lessons Hero Image</span>
                </label>
                {lessonsBannerImage && (
                  <button
                    type="button"
                    onClick={handleRemoveLessonsBanner}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Image</span>
                  </button>
                )}
              </div>

              {/* Lessons Hero Live Preview */}
              <div className="relative overflow-hidden rounded-2xl border border-subtle h-36 sm:h-44 w-full bg-subtle flex items-center justify-center">
                {lessonsBannerImage ? (
                  <>
                    <img
                      src={lessonsBannerImage}
                      alt="Lessons Hero Preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      style={{ filter: `brightness(${lessonsHeroBrightnessDraft}%)` }}
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center pointer-events-none">
                      <span
                        className="text-white text-base sm:text-lg font-bold tracking-tight line-clamp-1"
                        style={{
                          textShadow: '0 2px 16px rgba(0, 0, 0, 0.55), 0 1px 4px rgba(0, 0, 0, 0.45)',
                        }}
                      >
                        Sunday School Corner
                      </span>
                      <span
                        className="text-white/95 text-xs mt-0.5 line-clamp-1"
                        style={{
                          textShadow: '0 1px 12px rgba(0, 0, 0, 0.55), 0 1px 3px rgba(0, 0, 0, 0.45)',
                        }}
                      >
                        Lessons to read, study, and download.
                      </span>
                    </div>
                    <div className="absolute bottom-2.5 left-3 pointer-events-none">
                      <span className="text-white text-[11px] font-semibold px-2 py-0.5 rounded bg-black/55 backdrop-blur-xs">
                        Live Hero Preview · {lessonsHeroBrightnessDraft}%
                      </span>
                    </div>
                  </>
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center p-6 text-white text-center relative"
                    style={{
                      background:
                        'linear-gradient(135deg, var(--accent-gradient-start) 0%, var(--accent-gradient-end) 100%)',
                    }}
                  >
                    <span
                      className="text-white text-base sm:text-lg font-bold tracking-tight"
                      style={{
                        textShadow: '0 2px 16px rgba(0, 0, 0, 0.35), 0 1px 4px rgba(0, 0, 0, 0.25)',
                      }}
                    >
                      Sunday School Corner
                    </span>
                    <span className="text-white/90 text-xs mt-1">
                      Accent gradient fallback (no custom image set)
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <input
                  type="file"
                  ref={lessonsBannerFileInputRef}
                  onChange={handleLessonsBannerUpload}
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={lessonsBannerUploading}
                  onClick={() => lessonsBannerFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {lessonsBannerUploading ? (
                    <>
                      <Spinner size="xs" variant="accent" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-accent" />
                      <span>{lessonsBannerImage ? 'Replace Lessons Hero Image' : 'Upload Lessons Hero Image'}</span>
                    </>
                  )}
                </button>
                <span className="text-[11px] text-mut">
                  Stored in its own document. Automatically compressed (max 1600px wide, ~0.75 JPEG, under 600 KB).
                </span>
              </div>

              {/* Lessons Hero Brightness Slider (30% to 130% in 5% steps, default 100%) */}
              <div className="max-w-md space-y-1.5 pt-2">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <label htmlFor="lessons-hero-image-brightness" className="font-semibold text-main">
                    Lessons hero brightness
                  </label>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-semibold text-sec tabular-nums">{lessonsHeroBrightnessDraft}%</span>
                    <button
                      type="button"
                      onClick={handleResetLessonsHeroBrightness}
                      disabled={lessonsHeroBrightnessDraft === 100 && savedLessonsHeroBrightness === 100}
                      className="text-xs font-medium text-accent hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-default"
                    >
                      Reset to 100%
                    </button>
                  </div>
                </div>
                <input
                  id="lessons-hero-image-brightness"
                  type="range"
                  min={30}
                  max={130}
                  step={5}
                  value={lessonsHeroBrightnessDraft}
                  onChange={(e) => setLessonsHeroBrightnessDraft(clampHeroBrightness(Number(e.target.value)))}
                  onPointerUp={(e) => commitLessonsHeroBrightness(Number((e.target as HTMLInputElement).value))}
                  onKeyUp={(e) => commitLessonsHeroBrightness(Number((e.target as HTMLInputElement).value))}
                  onBlur={(e) => commitLessonsHeroBrightness(Number((e.target as HTMLInputElement).value))}
                  className="w-full accent-[var(--accent-base)] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] text-mut">
                  <span>30% (Darker)</span>
                  <span>100% (Original)</span>
                  <span>130% (Brighter)</span>
                </div>
                <p className="text-[11px] text-mut">
                  Adjusts the Viewer Lessons hero photo brightness only; hero text stays at full clarity.
                </p>
              </div>

              {lessonsBannerError && (
                <p className="text-xs text-red-500 flex items-center gap-1.5 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{lessonsBannerError}</span>
                </p>
              )}
            </div>

            {/* Lessons Google Drive folder link (optional) */}
            <div className="pt-2">
              <label
                htmlFor="lessons-drive-folder-link"
                className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5"
              >
                Lessons Google Drive folder link (optional)
              </label>
              <div className="relative">
                <input
                  id="lessons-drive-folder-link"
                  type="url"
                  value={lessonsDriveFolderInput}
                  onChange={(e) => {
                    setLessonsDriveFolderInput(e.target.value);
                    if (lessonsDriveFolderError) setLessonsDriveFolderError(null);
                  }}
                  onBlur={handleLessonsDriveFolderBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className={`w-full px-3.5 py-2.5 pr-16 rounded-xl border bg-field text-main text-sm focus:outline-none focus:ring-2 ${
                    lessonsDriveFolderError
                      ? 'border-red-500 focus:ring-red-400/40 focus:border-red-500'
                      : 'border-subtle focus:ring-accent/40 focus:border-accent'
                  }`}
                />
                {lessonsDriveFolderInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setLessonsDriveFolderInput('');
                      setLessonsDriveFolderError(null);
                      if (settings.lessonsDriveFolderLink) {
                        updateSettings({ lessonsDriveFolderLink: '' });
                      }
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-main px-2 py-1 rounded bg-subtle/50 hover:bg-subtle transition-colors cursor-pointer"
                    title="Clear Lessons Google Drive folder link"
                  >
                    Clear
                  </button>
                )}
              </div>
              {lessonsDriveFolderError ? (
                <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{lessonsDriveFolderError}</span>
                </p>
              ) : (
                <span className="text-xs text-mut mt-1.5 block">
                  Optional link shown on the public Lessons page to browse the full Google Drive folder.
                </span>
              )}
            </div>
          </div>

          {/* Pastor's Heart Image & Focus */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-accent" />
                <span>Pastor&apos;s Heart image</span>
              </label>
              {pastorsHeartImage && (
                <button
                  type="button"
                  onClick={handleRemovePastorsHeart}
                  className="text-xs text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              {/* Small square preview showing crop with selected focus */}
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl border border-subtle overflow-hidden bg-subtle shrink-0 flex items-center justify-center">
                {pastorsHeartImage ? (
                  <img
                    src={pastorsHeartImage}
                    alt="Pastor's Heart Image Preview"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${activePastorsHeartObjectClass}`}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center px-2 text-mut">
                    <HeartHandshake className="w-6 h-6 opacity-60 mb-1 text-accent" />
                    <span className="text-[11px] font-medium leading-tight">No image set</span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="file"
                    ref={pastorsHeartFileInputRef}
                    onChange={handlePastorsHeartUpload}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={pastorsHeartUploading}
                    onClick={() => pastorsHeartFileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {pastorsHeartUploading ? (
                      <>
                        <Spinner size="xs" variant="accent" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-accent" />
                        <span>{pastorsHeartImage ? 'Replace' : 'Upload image'}</span>
                      </>
                    )}
                  </button>
                  <span className="text-[11px] text-mut">
                    Shown in the Pastor&apos;s Heart card on Viewer Home. Compressed (longest side max 1200px, under 600 KB).
                  </span>
                </div>

                {/* Image focus selector */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-main">
                    Image focus
                  </span>
                  <div className="inline-flex flex-wrap gap-1.5">
                    {PASTORS_HEART_FOCUS_OPTIONS.map((opt) => {
                      const selected = activePastorsHeartFocus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            if (selected && settings.pastorsHeartImageFocus === opt.value) return;
                            updateSettings({ pastorsHeartImageFocus: opt.value });
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                            selected
                              ? 'border-accent bg-accent text-accent-contrast shadow-xs'
                              : 'border-subtle bg-surface text-sec hover:text-main hover:bg-surface-hover'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-mut">
                    Chooses which vertical area stays centered in the square crop.
                  </p>
                </div>

                {pastorsHeartError && (
                  <p className="text-xs text-red-500 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{pastorsHeartError}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Viewer Home Hero & Intro Copy (optional) */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle grid grid-cols-1 gap-4">
            <div>
              <label
                htmlFor="home-hero-title-input"
                className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5"
              >
                Home hero title (big text)
              </label>
              <div className="relative">
                <input
                  id="home-hero-title-input"
                  type="text"
                  value={homeHeroTitleInput}
                  onChange={(e) => setHomeHeroTitleInput(e.target.value)}
                  onBlur={handleHomeHeroTitleBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  maxLength={HOME_HERO_TITLE_MAX}
                  placeholder={settings.churchName || 'Our Church'}
                  className="w-full px-3.5 py-2.5 pr-16 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
                />
                {homeHeroTitleInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setHomeHeroTitleInput('');
                      if (normalizeHomeHeroTitle(settings.homeHeroTitle)) {
                        updateSettings({ homeHeroTitle: '' });
                      }
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-main px-2 py-1 rounded bg-subtle/50 hover:bg-subtle transition-colors cursor-pointer"
                    title="Clear custom hero title"
                  >
                    Clear
                  </button>
                )}
              </div>
              <span className="text-xs text-mut mt-1.5 block">
                Leave empty to use the church name.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
                Home welcome line (optional)
              </label>
              <input
                type="text"
                value={homeWelcomeLineInput}
                onChange={(e) => setHomeWelcomeLineInput(e.target.value)}
                onBlur={handleHomeWelcomeBlur}
                maxLength={140}
                placeholder={`Welcome to ${settings.churchName || 'Our Church'}`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
              />
              <span className="text-xs text-mut mt-1.5 block">
                Shown underneath the hero title on the Viewer Home hero. Leave blank for the default welcome line.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
                Home intro text (optional)
              </label>
              <textarea
                rows={3}
                value={homeIntroTextInput}
                onChange={(e) => setHomeIntroTextInput(e.target.value)}
                onBlur={handleHomeIntroBlur}
                maxLength={500}
                placeholder="This is our church bulletin board, online. See what's happening this week, check the calendar and schedules, and stay connected with your church family wherever you are."
                className="w-full px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent resize-y"
              />
              <span className="text-xs text-mut mt-1.5 block">
                Short introduction shown directly below the Viewer Home hero. Leave blank for the default text.
              </span>
            </div>
          </div>

          {/* Login Screen Background field */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-accent" />
                <span>Login screen image</span>
              </label>
              <span className="text-[11px] text-mut">
                {loginBackground.imageData
                  ? loginBackground.width && loginBackground.height
                    ? `${loginBackground.width} × ${loginBackground.height}`
                    : 'Custom image active'
                  : 'Default navy gradient'}
              </span>
            </div>

            {/* Small Preview */}
            <div className="relative overflow-hidden rounded-2xl border border-subtle h-32 sm:h-36 w-full max-w-md login-bg-navy flex items-center justify-center">
              {loginBackground.imageData ? (
                <>
                  <img
                    src={loginBackground.imageData}
                    alt="Login Screen Background Preview"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: `rgba(0, 0, 0, ${dimmingDraft / 100})` }}
                  />
                </>
              ) : (
                <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full blur-2xl opacity-45 bg-sky-500/25 pointer-events-none" />
              )}

              {/* Miniature card preview for contrast reference */}
              <div className="relative z-10 flex flex-col items-center gap-1.5 px-4 text-center pointer-events-none">
                <span
                  className="text-[11px] font-bold text-white tracking-tight"
                  style={
                    loginBackground.imageData
                      ? { textShadow: '0 1px 6px rgba(0, 0, 0, 0.75)' }
                      : undefined
                  }
                >
                  {settings.churchName || 'Our Church'}
                </span>
                <div className="rounded-lg bg-slate-900/65 backdrop-blur-md border border-white/15 px-4 py-1.5 shadow-md">
                  <span className="text-[10px] font-medium text-slate-200">
                    {loginBackground.imageData ? 'Custom background preview' : 'Default navy gradient'}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Buttons: Upload / Replace, Remove, Use default */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <input
                type="file"
                ref={loginBgFileInputRef}
                onChange={handleLoginBgUpload}
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
              />
              <button
                type="button"
                disabled={loginBgUploading}
                onClick={() => loginBgFileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                {loginBgUploading ? (
                  <>
                    <Spinner size="xs" variant="accent" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5 text-accent" />
                    <span>{loginBackground.imageData ? 'Replace' : 'Upload image'}</span>
                  </>
                )}
              </button>

              {loginBackground.imageData && (
                <button
                  type="button"
                  disabled={loginBgUploading}
                  onClick={handleRemoveLoginBg}
                  className="px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-surface hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}

              <button
                type="button"
                disabled={loginBgUploading || (!loginBackground.imageData && loginBackground.dimming === 20)}
                onClick={handleUseDefaultLoginBg}
                className="px-3.5 py-2 rounded-xl border border-subtle bg-surface hover:bg-surface-hover text-sec text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-default"
              >
                <RefreshCw className="w-3.5 h-3.5 text-sec" />
                <span>Use default</span>
              </button>
            </div>

            {/* Image dimming slider (0% to 60%, default 20%) */}
            <div className="max-w-md space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="login-bg-dimming" className="font-semibold text-main">
                  Image dimming
                </label>
                <span className="font-semibold text-sec tabular-nums">{dimmingDraft}%</span>
              </div>
              <input
                id="login-bg-dimming"
                type="range"
                min={0}
                max={60}
                step={1}
                value={dimmingDraft}
                onChange={(e) => setDimmingDraft(Number(e.target.value))}
                onPointerUp={(e) => commitLoginDimming(Number((e.target as HTMLInputElement).value))}
                onKeyUp={(e) => commitLoginDimming(Number((e.target as HTMLInputElement).value))}
                onBlur={(e) => commitLoginDimming(Number((e.target as HTMLInputElement).value))}
                className="w-full accent-[var(--accent-base)] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] text-mut">
                <span>0% (No overlay)</span>
                <span>20% (Default)</span>
                <span>60% (Darkest)</span>
              </div>
            </div>

            <span className="text-[11px] text-mut block">
              JPG, PNG, or WebP. Resized to max 1920px wide and compressed to JPEG (~0.8) under 600 KB before saving.
            </span>

            {loginBgError && (
              <p className="text-xs text-red-500 flex items-center gap-1.5 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{loginBgError}</span>
              </p>
            )}
          </div>
        </div>
      </CollapsibleSettingsCard>

      {/* Appearance Section (Color Scheme, Theme Catalogue & Accent Color) */}
      <CollapsibleSettingsCard
        id="appearance"
        title="Appearance"
        icon={<Palette className="w-4 h-4 text-accent" />}
        isOpen={openSections.appearance}
        onToggle={() => toggleSection('appearance')}
        headerRight={
          <span className="text-xs text-mut font-medium">
            {totalAppearanceCombinations} Theme, Scheme &amp; Accent Combinations
          </span>
        }
      >

        {/* 1. Color Scheme */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-main uppercase tracking-wider">
              Color scheme
            </span>
            <span className="text-xs text-mut">Applies immediately</span>
          </div>

          <div className="grid grid-cols-2 gap-3 max-w-md">
            {(
              [
                { id: 'light' as ColorScheme, label: 'Light', Icon: Sun },
                { id: 'dark' as ColorScheme, label: 'Dark', Icon: Moon },
              ]
            ).map(({ id, label, Icon }) => {
              const isSelected = activeAppearance.colorScheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateSettings({ colorScheme: id })}
                  className={`px-4 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'border-accent ring-2 ring-accent/30 bg-accent-tint/30'
                      : 'border-subtle hover:border-strong bg-field'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-accent' : 'text-sec'}`} />
                    <span className="font-semibold text-sm text-main">{label}</span>
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Theme Catalogue */}
        <div className="pt-5 border-t border-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-main uppercase tracking-wider">
              Theme
            </span>
            <span className="text-xs text-mut">
              Showing {activeAppearance.colorScheme === 'dark' ? 'Dark' : 'Light'} palettes
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
            {THEME_CATALOGUE.map((t) => {
              const isSelected = activeAppearance.theme === t.id;
              const palette = activeAppearance.colorScheme === 'dark' ? t.dark : t.light;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateSettings({ theme: t.id })}
                  className={`p-3.5 rounded-xl border text-left transition-all h-full flex flex-col items-start justify-start cursor-pointer ${
                    isSelected
                      ? 'border-accent ring-2 ring-accent/30 bg-accent-tint/30'
                      : 'border-subtle hover:border-strong bg-field'
                  }`}
                >
                  <div className="flex items-center justify-between w-full h-6 mb-2.5">
                    <span className="font-semibold text-sm text-main">{t.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                  </div>

                  {/* Mini Theme Swatch Preview (Page -> Card -> Field + Text) */}
                  <div
                    className="w-full h-12 rounded-lg p-1.5 mb-2.5 shrink-0 flex items-center gap-1.5 border"
                    style={{
                      backgroundColor: palette.page,
                      borderColor: palette.border,
                    }}
                  >
                    <div
                      className="flex-1 h-full rounded-md border px-2 py-1 flex flex-col justify-between"
                      style={{
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      }}
                    >
                      <div className="flex items-center gap-1">
                        <span
                          className="h-1.5 w-8 rounded-full"
                          style={{ backgroundColor: palette.text }}
                        />
                        <span
                          className="h-1.5 w-4 rounded-full"
                          style={{ backgroundColor: palette.muted }}
                        />
                      </div>
                      <div
                        className="h-2.5 w-full rounded border"
                        style={{
                          backgroundColor: palette.field,
                          borderColor: palette.border,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-h-[34px] flex items-start">
                    <span className="text-xs text-mut leading-snug">{t.description}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Accent Color */}
        <div className="pt-5 border-t border-subtle space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Accent Color</span>
            </h3>
            <span className="text-xs text-mut">
              Contrast-adjusted for {activeAppearance.colorScheme === 'dark' ? 'Dark' : 'Light'} mode
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-stretch">
            {ACCENT_CATALOGUE.map((acc) => {
              const isSelected = settings.accentColor === acc.id;
              const swatchHex = activeAppearance.colorScheme === 'dark' ? acc.swatchDark : acc.swatchLight;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => updateSettings({ accentColor: acc.id })}
                  className={`p-3.5 rounded-xl border text-left transition-all h-full flex flex-col items-start justify-start cursor-pointer ${
                    isSelected
                      ? 'border-accent ring-2 ring-accent/30 bg-accent-tint/30'
                      : 'border-subtle hover:border-strong bg-field'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-1 min-h-[24px] mb-2.5">
                    <span className="font-semibold text-[13px] text-main leading-tight">{acc.label}</span>
                    {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                  </div>
                  <div
                    className="w-full h-10 rounded-lg mb-2.5 shrink-0 shadow-xs border border-subtle"
                    style={{ backgroundColor: swatchHex }}
                  />
                  <div className="flex-1 min-h-[36px] flex items-start">
                    <span className="text-[11px] text-mut leading-snug">{acc.description}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </CollapsibleSettingsCard>

      {/* Date & Time Preferences */}
      <CollapsibleSettingsCard
        id="regional"
        title="Regional & Calendar Preferences"
        icon={<Calendar className="w-4 h-4 text-accent" />}
        isOpen={openSections.regional}
        onToggle={() => toggleSection('regional')}
      >

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Week Starts On
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['sunday', 'monday'] as WeekStartDay[]).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => updateSettings({ weekStartDay: day })}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium capitalize transition-all cursor-pointer ${
                    settings.weekStartDay === day
                      ? 'border-accent bg-accent text-accent-contrast font-semibold shadow-xs'
                      : 'border-subtle bg-surface text-sec hover:bg-surface-hover'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
            <span className="text-xs text-mut mt-1.5 block">
              Controls calendar column layout and weekly roster generation.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Time Display Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['12h', '24h'] as TimeFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => updateSettings({ timeFormat: fmt })}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    settings.timeFormat === fmt
                      ? 'border-accent bg-accent text-accent-contrast font-semibold shadow-xs'
                      : 'border-subtle bg-surface text-sec hover:bg-surface-hover'
                  }`}
                >
                  {fmt === '12h' ? '12-Hour (e.g. 10:30 AM)' : '24-Hour (e.g. 10:30)'}
                </button>
              ))}
            </div>
            <span className="text-xs text-mut mt-1.5 block">
              All dates and times are displayed in your device's local timezone.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Clock style
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['digital', 'analog'] as ClockStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => updateSettings({ clockStyle: style })}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium capitalize transition-all cursor-pointer ${
                    (settings.clockStyle || 'digital') === style
                      ? 'border-accent bg-accent text-accent-contrast font-semibold shadow-xs'
                      : 'border-subtle bg-surface text-sec hover:bg-surface-hover'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
            <span className="text-xs text-mut mt-1.5 block">
              Chooses the Home banner clock display for everyone.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Banner text color
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['white', 'black'] as ClockColor[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => updateSettings({ clockColor: color })}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium capitalize transition-all cursor-pointer ${
                    (settings.clockColor || 'white') === color
                      ? 'border-accent bg-accent text-accent-contrast font-semibold shadow-xs'
                      : 'border-subtle bg-surface text-sec hover:bg-surface-hover'
                  }`}
                >
                  {color}
                </button>
              ))}
            </div>
            <span className="text-xs text-mut mt-1.5 block">
              Pick White or Black to contrast all text and the clock on your Home banner.
            </span>
          </div>

          {/* Show Daily Bible Verse Toggle */}
          <div className="sm:col-span-2 pt-4 border-t border-subtle flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-xs font-semibold text-main uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-accent" />
                <span>Show daily Bible verse</span>
              </label>
              <p className="text-xs text-mut">
                Displays an inspirational KJV Bible verse on the Home dashboard that changes each day.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showDailyVerse !== false}
                onChange={(e) => updateSettings({ showDailyVerse: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-strong after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent border border-subtle"></div>
            </label>
          </div>
        </div>
      </CollapsibleSettingsCard>

      {/* Account Security & Password Change */}
      <CollapsibleSettingsCard
        id="secretary-security"
        title="Secretary Account & Security"
        icon={<Lock className="w-4 h-4 text-accent" />}
        isOpen={openSections['secretary-security']}
        onToggle={() => toggleSection('secretary-security')}
      >

        <div className="flex items-center justify-between pb-4 border-b border-subtle">
          <div>
            <span className="text-xs text-mut uppercase font-semibold">Active Username</span>
            <div className="text-base font-bold text-main">{username}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="max-w-md space-y-1.5 pb-4 border-b border-subtle">
          <label
            htmlFor="secretary-greeting-name"
            className="block text-xs font-semibold text-main uppercase tracking-wider"
          >
            Your name (used in greetings)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="secretary-greeting-name"
              type="text"
              value={secretaryNameInput}
              onChange={(e) => setSecretaryNameInput(e.target.value)}
              onBlur={handleSaveSecretaryName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveSecretaryName();
                }
              }}
              placeholder="e.g. Sis. Anna"
              maxLength={60}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
            {secretaryNameInput.trim() !== (settings.secretaryName || '') && (
              <button
                type="button"
                onClick={handleSaveSecretaryName}
                className="px-3.5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-contrast text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                Save
              </button>
            )}
          </div>
          <span className="text-xs text-mut block">
            Optional. Appears in the Home greeting banner (leave blank to greet without a name).
          </span>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
          <h3 className="text-sm font-semibold text-main">Change Password</h3>

          {passwordSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-main uppercase tracking-wider mb-1.5">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-subtle bg-field text-main text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-contrast font-medium text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            {savingPassword ? (
              <>
                <Spinner size="xs" variant="contrast" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </button>
        </form>
      </CollapsibleSettingsCard>

      {/* Automatic Idle Logout (Settings > Security) */}
      <CollapsibleSettingsCard
        id="idle-logout"
        title="Security · Automatic Idle Logout"
        subtitle="Automatically log out after inactivity with a 60-second warning. Never logs out while a save, AI request, or file download is running."
        icon={<Clock className="w-4 h-4 text-accent" />}
        isOpen={openSections['idle-logout']}
        onToggle={() => toggleSection('idle-logout')}
        headerRight={
          savingIdleSettings ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-sec font-medium">
              <Spinner size="xs" variant="accent" />
              <span>Saving...</span>
            </span>
          ) : idleSavedMsg ? (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{idleSavedMsg}</span>
            </span>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Secretary Idle Timeout */}
          <div className="p-4 rounded-xl bg-subtle/60 border border-subtle space-y-2.5">
            <div>
              <span className="text-xs font-semibold text-main uppercase tracking-wider block">
                Secretary Idle Timeout
              </span>
              <span className="text-[11px] text-mut">Default: 60 minutes</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {IDLE_TIMEOUT_OPTIONS.map((opt) => {
                const current = typeof viewerSettings.secretaryIdleMinutes === 'number'
                  ? viewerSettings.secretaryIdleMinutes
                  : 60;
                const selected = current === opt.value;
                return (
                  <button
                    key={`sec-${opt.value}`}
                    type="button"
                    disabled={savingIdleSettings}
                    onClick={async () => {
                      if (selected) return;
                      setSavingIdleSettings(true);
                      setIdleSavedMsg(null);
                      try {
                        await updateViewerSettings({ secretaryIdleMinutes: opt.value });
                        setIdleSavedMsg('Saved');
                        setTimeout(() => setIdleSavedMsg(null), 2500);
                      } finally {
                        setSavingIdleSettings(false);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      selected
                        ? 'border-accent bg-accent text-accent-contrast shadow-xs'
                        : 'border-subtle bg-surface text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Viewer Idle Timeout */}
          <div className="p-4 rounded-xl bg-subtle/60 border border-subtle space-y-2.5">
            <div>
              <span className="text-xs font-semibold text-main uppercase tracking-wider block">
                Viewer Idle Timeout
              </span>
              <span className="text-[11px] text-mut">Default: 30 minutes</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {IDLE_TIMEOUT_OPTIONS.map((opt) => {
                const current = typeof viewerSettings.viewerIdleMinutes === 'number'
                  ? viewerSettings.viewerIdleMinutes
                  : 30;
                const selected = current === opt.value;
                return (
                  <button
                    key={`view-${opt.value}`}
                    type="button"
                    disabled={savingIdleSettings}
                    onClick={async () => {
                      if (selected) return;
                      setSavingIdleSettings(true);
                      setIdleSavedMsg(null);
                      try {
                        await updateViewerSettings({ viewerIdleMinutes: opt.value });
                        setIdleSavedMsg('Saved');
                        setTimeout(() => setIdleSavedMsg(null), 2500);
                      } finally {
                        setSavingIdleSettings(false);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      selected
                        ? 'border-accent bg-accent text-accent-contrast shadow-xs'
                        : 'border-subtle bg-surface text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </CollapsibleSettingsCard>

      {/* Viewer Access Section */}
      <ViewerAccessSettingsSection
        isOpen={openSections['viewer-access']}
        onToggle={() => toggleSection('viewer-access')}
      />

      {/* Data Management & Backup */}
      <DataBackupSection
        isOpen={openSections['data-backup']}
        onToggle={() => toggleSection('data-backup')}
      />
    </div>
  );
};
