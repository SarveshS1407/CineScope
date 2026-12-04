import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  User,
  UserPlus,
} from 'lucide-react';
import type {
  AuditoriumSpec,
  Cinema,
  CityName,
  IngestionSnapshot,
  Movie,
  Show,
  UserProfile,
} from '../domain/types';
import {
  CURATED_AVATAR_PRESETS,
  type EmailDeliveryInfo,
  type NotificationPreferences,
  type PrivacySettings,
  type UserSessionInfo,
} from '../domain/authTypes';
import { useAuth } from '../context/AuthContext';
import {
  changeAccountPassword,
  listActiveSessions,
  requestAccountEmailChange,
  revokeActiveSession,
} from '../services/authApi';
import { evaluatePasswordStrength, validateAvatarDataUrl } from '../utils/passwordPolicy';
import { DataAcquisitionDashboard } from './admin/DataAcquisitionDashboard';
import { LogoComparisonGallery } from './brand/LogoComparisonGallery';
import { PasswordStrengthMeter } from './auth/PasswordStrengthMeter';
import { UserAvatar } from './auth/UserAvatar';

interface ProfileViewProps {
  profile: UserProfile;
  auditoriums: AuditoriumSpec[];
  movies: Movie[];
  cinemas: Cinema[];
  shows: Show[];
  ingestionSnapshot: IngestionSnapshot | null;
  bookingCount: number;
  favouriteCount: number;
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onTriggerSync: () => Promise<void>;
  onLogout: () => void;
  onOpenBookings: () => void;
  onOpenFavourites: () => void;
  onNavigateInternalUrl?: (url: string) => void;
}

type SettingsTab = 'profile' | 'security' | 'preferences' | 'privacy' | 'account';

const CITIES: CityName[] = [
  'Chennai',
  'Mumbai',
  'Delhi NCR',
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Kolkata',
  'Ahmedabad',
  'Kochi',
  'Coimbatore',
  'Jaipur',
  'Lucknow',
  'Chandigarh',
  'Indore',
  'Visakhapatnam',
];

const LANGUAGES = ['Tamil', 'English', 'Hindi', 'Telugu', 'Malayalam', 'Kannada'];
const GENRES = [
  'Thriller',
  'Sci-Fi',
  'Drama',
  'Action',
  'Comedy',
  'Horror',
  'Romance',
  'Animation',
  'Documentary',
];
const FORMATS = ['IMAX 2D', 'IMAX 3D', 'Dolby Atmos', '4DX', 'ScreenX', '2D Standard'];
const CHAINS = ['PVR INOX', 'AGS Cinemas', 'Sathyam / SPI', 'Cinepolis', 'IMAX', 'Independent'];
const ACCENT_SWATCHES = ['#FF6B61', '#D9B779', '#71B8A4', '#8295D8', '#D287B5', '#E59D5C'];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  auditoriums: _auditoriums,
  movies,
  cinemas,
  shows,
  ingestionSnapshot,
  bookingCount,
  favouriteCount,
  onUpdateProfile,
  onTriggerSync,
  onLogout,
  onOpenBookings,
  onOpenFavourites,
  onNavigateInternalUrl,
}) => {
  const {
    user,
    isAuthenticated,
    openAuthModal,
    updateAccountProfile,
    resendVerification,
    signOutEverywhere,
    deleteAccount,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Profile tab form state
  const [displayName, setDisplayName] = useState(user?.displayName || profile.name);
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [favouriteMovie, setFavouriteMovie] = useState(user?.favouriteMovie || '');
  const [avatarPreset, setAvatarPreset] = useState(user?.avatarPreset || 'cinema_coral');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(user?.avatarDataUrl ?? null);
  const [favouriteGenres, setFavouriteGenres] = useState<string[]>(user?.favouriteGenres || []);
  const [favouriteFormats, setFavouriteFormats] = useState<string[]>(user?.favouriteFormats || []);
  const [favouriteChains, setFavouriteChains] = useState<string[]>(
    user?.favouriteCinemaChains || [],
  );
  const [profileAccent, setProfileAccent] = useState(user?.profileAccent || '#FF6B61');

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Security tab state
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [resendDelivery, setResendDelivery] = useState<EmailDeliveryInfo | null>(null);
  const [securityMsg, setSecurityMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Change email state
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailChangeSaving, setEmailChangeSaving] = useState(false);
  const [emailChangeDelivery, setEmailChangeDelivery] = useState<EmailDeliveryInfo | null>(null);
  const [emailChangeMsg, setEmailChangeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Account deletion state
  const [deletePassword, setDeletePassword] = useState('');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletedSuccessMessage, setDeletedSuccessMessage] = useState<string | null>(null);

  // Sync local form fields when authenticated user updates
  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
    setBio(user.bio);
    setFavouriteMovie(user.favouriteMovie);
    setAvatarPreset(user.avatarPreset);
    setAvatarDataUrl(user.avatarDataUrl);
    setFavouriteGenres(user.favouriteGenres);
    setFavouriteFormats(user.favouriteFormats);
    setFavouriteChains(user.favouriteCinemaChains);
    setProfileAccent(user.profileAccent);
  }, [user]);

  const loadSessions = async () => {
    if (!isAuthenticated) return;
    setSessionsLoading(true);
    try {
      const res = await listActiveSessions();
      setSessions(res.sessions);
    } catch {
      // ignore transient error
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'security' && isAuthenticated) {
      void loadSessions();
    }
  }, [activeTab, isAuthenticated]);

  const openPreviewLink = (actionUrl: string) => {
    if (!onNavigateInternalUrl) return;
    try {
      const u = new URL(actionUrl);
      onNavigateInternalUrl(`${u.pathname}${u.search}`);
    } catch {
      onNavigateInternalUrl(actionUrl);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileMsg(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setProfileMsg({ type: 'err', text: 'Only PNG, JPEG, or WebP images are supported.' });
      return;
    }
    if (file.size > 350 * 1024) {
      setProfileMsg({ type: 'err', text: 'Profile image must be under 350 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const valid = validateAvatarDataUrl(raw);
      if (!valid.valid) {
        setProfileMsg({ type: 'err', text: valid.error || 'Invalid image.' });
        return;
      }
      setAvatarDataUrl(valid.value);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user) return;
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      await updateAccountProfile({
        displayName: displayName.trim(),
        username: username.trim(),
        bio: bio.trim(),
        favouriteMovie: favouriteMovie.trim(),
        avatarPreset,
        avatarDataUrl,
        favouriteGenres,
        favouriteFormats,
        favouriteCinemaChains: favouriteChains,
        profileAccent,
      });
      setProfileMsg({ type: 'ok', text: 'Profile details saved.' });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwSaving) return;
    setPwMsg(null);

    const strength = evaluatePasswordStrength(newPassword, {
      email: user?.email,
      displayName: user?.displayName,
    });
    if (!strength.isAcceptable) {
      setPwMsg({
        type: 'err',
        text: `New password is too weak (${strength.label}). ${strength.guidance[0] || ''}`,
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwMsg({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }

    setPwSaving(true);
    try {
      const res = await changeAccountPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwMsg({
        type: 'ok',
        text:
          res.revokedOtherSessions > 0
            ? `Password updated. ${res.revokedOtherSessions} other session(s) signed out.`
            : res.message,
      });
      void loadSessions();
    } catch (err) {
      setPwMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not change password.',
      });
    } finally {
      setPwSaving(false);
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailChangeSaving) return;
    setEmailChangeMsg(null);
    setEmailChangeDelivery(null);
    setEmailChangeSaving(true);
    try {
      const res = await requestAccountEmailChange({
        currentPassword: emailChangePassword,
        newEmail: newEmailInput.trim(),
      });
      setEmailChangePassword('');
      setNewEmailInput('');
      setEmailChangeDelivery(res.delivery);
      setEmailChangeMsg({ type: 'ok', text: res.message });
    } catch (err) {
      setEmailChangeMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not start email change.',
      });
    } finally {
      setEmailChangeSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setSecurityMsg(null);
    try {
      const delivery = await resendVerification();
      setResendDelivery(delivery);
      setSecurityMsg({ type: 'ok', text: 'Fresh verification link ready.' });
    } catch (err) {
      setSecurityMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not resend verification email.',
      });
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSecurityMsg(null);
    try {
      const res = await revokeActiveSession(sessionId);
      if (res.signedOutCurrent) {
        onLogout();
      } else {
        setSessions(res.sessions);
        setSecurityMsg({ type: 'ok', text: 'Session signed out.' });
      }
    } catch (err) {
      setSecurityMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not revoke session.',
      });
    }
  };

  const handleNotificationToggle = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!user) return;
    await updateAccountProfile({
      notifications: {
        ...user.notifications,
        [key]: value,
      },
    });
  };

  const handlePrivacyChange = async (
    key: keyof PrivacySettings,
    value: PrivacySettings[keyof PrivacySettings],
  ) => {
    if (!user) return;
    await updateAccountProfile({
      privacy: {
        ...user.privacy,
        [key]: value,
      },
    });
  };

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteBusy) return;
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      const msg = await deleteAccount(deletePassword, deletePhrase);
      setDeletedSuccessMessage(msg);
      setDeletePassword('');
      setDeletePhrase('');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleChip = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  return (
    <div className="space-y-6 pb-8" data-testid="profile-settings-view">
      {deletedSuccessMessage && (
        <div
          role="status"
          data-testid="account-deleted-banner"
          className="rounded-2xl bg-[#71B8A4]/15 border border-[#71B8A4]/45 p-4 text-sm text-[#236352] dark:text-[#9FD8C8] flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{deletedSuccessMessage}</span>
        </div>
      )}

      {/* GUEST VIEW — Clean Guest Experience with One-Tap Upgrade */}
      {!isAuthenticated || !user ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-6 space-y-5">
            <div className="flex items-start gap-4">
              <UserAvatar displayName="Guest Moviegoer" avatarPreset="projector_gold" size="lg" />
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#D9B779] font-semibold">
                  Guest Mode
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Browsing as Guest
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
                  Create a CineScope account to permanently sync your watchlist ({favouriteCount}{' '}
                  saved), bookings ({bookingCount}), city preferences, and security settings across
                  devices.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                data-testid="guest-create-account-btn"
                onClick={() => openAuthModal({ mode: 'signup' })}
                className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Create Free Account</span>
              </button>
              <button
                type="button"
                data-testid="guest-signin-btn"
                onClick={() => openAuthModal({ mode: 'signin' })}
                className="min-h-[44px] px-5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Sign In to Existing Account
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
              Guest Preferences
            </h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  Preferred City
                </label>
                <select
                  value={profile.preferredCity}
                  onChange={(e) => onUpdateProfile({ preferredCity: e.target.value as CityName })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  {CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  Appearance
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['dark', 'light'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateProfile({ theme: t })}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                        profile.theme === t
                          ? 'bg-[#FF6B61]/15 border-[#FF6B61] text-[#C9382F] dark:text-[#FF867E]'
                          : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                      }`}
                    >
                      {t === 'dark' ? 'Cinema Midnight' : 'Warm Light'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* AUTHENTICATED ACCOUNT SETTINGS HUB */
        <div className="space-y-5">
          {/* Identity Banner */}
          <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar
                displayName={user.displayName}
                avatarPreset={user.avatarPreset}
                avatarDataUrl={user.avatarDataUrl}
                verified={user.emailVerified}
                size="lg"
                showVerifiedDot
              />
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-[#1A1C22] dark:text-[#F3EEE5] truncate">
                    {user.displayName}
                  </h2>
                  <span className="text-xs font-mono text-[#6A6E7A] dark:text-[#858B96]">
                    @{user.username}
                  </span>
                  {user.emailVerified ? (
                    <span
                      data-testid="profile-email-verified-badge"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#71B8A4]/15 text-[#286B59] dark:text-[#71B8A4]"
                    >
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      Verified
                    </span>
                  ) : (
                    <span
                      data-testid="profile-email-unverified-badge"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#D9B779]/20 text-[#8C6420] dark:text-[#D9B779]"
                    >
                      Unverified Email
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] truncate">{user.email}</p>
                <p className="text-[11px] text-[#727786] dark:text-[#858B96]">
                  Member since {new Date(user.createdAt).toLocaleDateString()} · {bookingCount}{' '}
                  bookings · {favouriteCount} saved
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenBookings}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Ticket Wallet
              </button>
              <button
                type="button"
                onClick={onOpenFavourites}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Watchlist
              </button>
              <button
                type="button"
                data-testid="profile-signout-btn"
                onClick={onLogout}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#FF6B61]/12 border border-[#FF6B61]/35 text-xs font-semibold text-[#C9382F] dark:text-[#FF867E] inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Settings Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Account settings categories"
            className="flex flex-wrap gap-1.5 p-1 rounded-2xl bg-[#EAE6DC] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946]"
          >
            {(
              [
                { id: 'profile', label: 'Profile', icon: User },
                { id: 'security', label: 'Security', icon: Shield },
                { id: 'preferences', label: 'Preferences', icon: Sliders },
                { id: 'privacy', label: 'Privacy', icon: Eye },
                { id: 'account', label: 'Account', icon: Lock },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`settings-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#FF6B61] text-white shadow-xs'
                      : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ========== 1. PROFILE TAB ========== */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              data-testid="settings-panel-profile"
              className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-6 space-y-5"
            >
              {profileMsg && (
                <div
                  role="status"
                  data-testid="profile-save-feedback"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    profileMsg.type === 'ok'
                      ? 'bg-[#71B8A4]/14 border-[#71B8A4]/40 text-[#236352] dark:text-[#9FD8C8]'
                      : 'bg-[#FF6B61]/12 border-[#FF6B61]/40 text-[#B42D24] dark:text-[#FFA29B]'
                  }`}
                >
                  {profileMsg.text}
                </div>
              )}

              {/* Avatar customization */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#E2DFD7] dark:border-[#333946]">
                <UserAvatar
                  displayName={displayName || user.displayName}
                  avatarPreset={avatarPreset}
                  avatarDataUrl={avatarDataUrl}
                  verified={user.emailVerified}
                  size="xl"
                  showVerifiedDot
                />
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                    Profile Avatar
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CURATED_AVATAR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAvatarPreset(preset.id);
                          setAvatarDataUrl(null);
                        }}
                        title={preset.label}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          !avatarDataUrl && avatarPreset === preset.id
                            ? 'border-white scale-110 ring-2 ring-[#FF6B61]'
                            : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${preset.bgFrom}, ${preset.bgTo})`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-medium text-[#C9382F] dark:text-[#D9B779] cursor-pointer hover:underline">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload photo (PNG/JPEG/WebP, max 350 KB)</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                    </label>
                    {avatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarDataUrl(null)}
                        className="text-[#858B96] hover:text-[#FF6B61]"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    data-testid="settings-display-name"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#858B96]">
                      @
                    </span>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      data-testid="settings-username"
                      className="w-full min-h-[42px] pl-8 pr-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Favourite All-Time Film
                  </label>
                  <input
                    type="text"
                    value={favouriteMovie}
                    onChange={(e) => setFavouriteMovie(e.target.value)}
                    placeholder="e.g. Interstellar, Vikram, Dune: Part Two"
                    data-testid="settings-fav-movie"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Profile Accent
                  </label>
                  <div className="flex items-center gap-2 min-h-[42px]">
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setProfileAccent(swatch)}
                        aria-label={`Select accent ${swatch}`}
                        className={`w-7 h-7 rounded-full border-2 ${
                          profileAccent === swatch
                            ? 'border-white scale-110 ring-2 ring-[#FF6B61]'
                            : 'border-transparent opacity-80'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  Cinema Bio ({bio.length}/280)
                </label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  data-testid="settings-bio"
                  placeholder="Share your favourite cinema row, director, or movie-night ritual..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  Favourite Genres
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleChip(favouriteGenres, g, setFavouriteGenres)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        favouriteGenres.includes(g)
                          ? 'bg-[#D9B779]/18 border-[#D9B779] text-[#8C6420] dark:text-[#EED39C]'
                          : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Preferred Auditorium Formats
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {FORMATS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => toggleChip(favouriteFormats, f, setFavouriteFormats)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          favouriteFormats.includes(f)
                            ? 'bg-[#71B8A4]/18 border-[#71B8A4] text-[#286B59] dark:text-[#9FD8C8]'
                            : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Favourite Cinema Chains
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CHAINS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleChip(favouriteChains, c, setFavouriteChains)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          favouriteChains.includes(c)
                            ? 'bg-[#8295D8]/18 border-[#8295D8] text-[#3F539A] dark:text-[#B8C5F2]'
                            : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={profileSaving}
                  data-testid="settings-save-profile-btn"
                  className="cinema-btn min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  {profileSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{profileSaving ? 'Saving…' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          )}

          {/* ========== 2. SECURITY TAB ========== */}
          {activeTab === 'security' && (
            <div className="space-y-5" data-testid="settings-panel-security">
              {securityMsg && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs border ${
                    securityMsg.type === 'ok'
                      ? 'bg-[#71B8A4]/14 border-[#71B8A4]/40 text-[#236352] dark:text-[#9FD8C8]'
                      : 'bg-[#FF6B61]/12 border-[#FF6B61]/40 text-[#B42D24] dark:text-[#FFA29B]'
                  }`}
                >
                  {securityMsg.text}
                </div>
              )}

              {/* Email Verification Status */}
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-[#D9B779]" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                        Email Verification
                      </h3>
                      <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                        {user.email} —{' '}
                        {user.emailVerified
                          ? 'Verified and secured'
                          : 'Verification pending'}
                      </p>
                    </div>
                  </div>
                  {!user.emailVerified && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#D9B779] text-[#15171C] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resend Link</span>
                    </button>
                  )}
                </div>

                {resendDelivery?.actionUrl && (
                  <div className="rounded-xl bg-[#15171C] border border-[#71B8A4]/35 p-3 text-xs space-y-2">
                    <p className="text-[#B1B4BC]">{resendDelivery.notice}</p>
                    <button
                      type="button"
                      onClick={() => openPreviewLink(resendDelivery.actionUrl!)}
                      className="inline-flex items-center gap-1.5 text-[#71B8A4] font-semibold hover:underline"
                    >
                      <span>Open Verification Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Change Password */}
                <form
                  onSubmit={handleChangePasswordSubmit}
                  className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-3.5"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#FF6B61]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                      Change Password
                    </h3>
                  </div>

                  {pwMsg && (
                    <div
                      data-testid="change-password-feedback"
                      className={`rounded-xl px-3 py-2 text-xs border ${
                        pwMsg.type === 'ok'
                          ? 'bg-[#71B8A4]/14 border-[#71B8A4]/40 text-[#236352] dark:text-[#9FD8C8]'
                          : 'bg-[#FF6B61]/12 border-[#FF6B61]/40 text-[#B42D24] dark:text-[#FFA29B]'
                      }`}
                    >
                      {pwMsg.text}
                    </div>
                  )}

                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    data-testid="security-current-password"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password"
                    data-testid="security-new-password"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <PasswordStrengthMeter
                    password={newPassword}
                    email={user.email}
                    displayName={user.displayName}
                    compact
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    data-testid="security-confirm-password"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <button
                    type="submit"
                    disabled={pwSaving}
                    data-testid="security-change-password-btn"
                    className="cinema-btn w-full min-h-[42px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {pwSaving ? 'Updating…' : 'Update Password'}
                  </button>
                </form>

                {/* Change Email */}
                <form
                  onSubmit={handleRequestEmailChange}
                  className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-3.5"
                >
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#D9B779]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                      Change Email Address
                    </h3>
                  </div>
                  <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                    Requires your current password. Your email updates only after you verify the new
                    address.
                  </p>

                  {user.pendingEmail && (
                    <p className="text-xs text-[#D9B779] font-medium">
                      Pending verification: {user.pendingEmail}
                    </p>
                  )}

                  {emailChangeMsg && (
                    <div
                      data-testid="change-email-feedback"
                      className={`rounded-xl px-3 py-2 text-xs border ${
                        emailChangeMsg.type === 'ok'
                          ? 'bg-[#71B8A4]/14 border-[#71B8A4]/40 text-[#236352] dark:text-[#9FD8C8]'
                          : 'bg-[#FF6B61]/12 border-[#FF6B61]/40 text-[#B42D24] dark:text-[#FFA29B]'
                      }`}
                    >
                      {emailChangeMsg.text}
                    </div>
                  )}

                  <input
                    type="email"
                    required
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="New email address"
                    data-testid="security-new-email"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={emailChangePassword}
                    onChange={(e) => setEmailChangePassword(e.target.value)}
                    placeholder="Confirm current password"
                    data-testid="security-email-password"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />

                  <button
                    type="submit"
                    disabled={emailChangeSaving}
                    data-testid="security-change-email-btn"
                    className="cinema-btn w-full min-h-[42px] rounded-xl bg-[#D9B779] hover:bg-[#e5c58a] disabled:opacity-60 text-[#15171C] text-xs font-semibold"
                  >
                    {emailChangeSaving ? 'Sending confirmation…' : 'Send Email Confirmation'}
                  </button>

                  {emailChangeDelivery?.actionUrl && (
                    <div className="rounded-xl bg-[#15171C] border border-[#D9B779]/35 p-3 text-xs space-y-2">
                      <p className="text-[#B1B4BC]">{emailChangeDelivery.notice}</p>
                      <button
                        type="button"
                        data-testid="security-confirm-email-preview-btn"
                        onClick={() => openPreviewLink(emailChangeDelivery.actionUrl!)}
                        className="inline-flex items-center gap-1.5 text-[#D9B779] font-semibold hover:underline"
                      >
                        <span>Confirm New Email Link</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </form>
              </div>

              {/* Active Sessions */}
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#71B8A4]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                      Active Sessions ({sessions.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    data-testid="security-signout-all-btn"
                    onClick={async () => {
                      await signOutEverywhere();
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#FF6B61]/12 border border-[#FF6B61]/35 text-xs font-semibold text-[#C9382F] dark:text-[#FF867E]"
                  >
                    Sign Out Everywhere
                  </button>
                </div>

                {sessionsLoading ? (
                  <p className="text-xs text-[#858B96]">Loading active sessions…</p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        data-testid="active-session-row"
                        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-2">
                            <span>{s.deviceLabel}</span>
                            {s.isCurrent && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#71B8A4]/18 text-[#286B59] dark:text-[#71B8A4]">
                                Current device
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#6A6E7A] dark:text-[#858B96]">
                            Last active {new Date(s.lastActiveAt).toLocaleString()} ·{' '}
                            {s.rememberMe ? '30-day session' : '24-hour session'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id)}
                          className="px-2.5 py-1 rounded-lg border border-[#DDD9CE] dark:border-[#333946] text-[11px] font-medium text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#FF6B61]"
                        >
                          {s.isCurrent ? 'Sign Out' : 'Revoke'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========== 3. PREFERENCES TAB ========== */}
          {activeTab === 'preferences' && (
            <div
              data-testid="settings-panel-preferences"
              className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-6 space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Preferred City
                  </label>
                  <select
                    value={user.preferredCity}
                    onChange={(e) =>
                      void updateAccountProfile({ preferredCity: e.target.value as CityName })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F4EF] dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Theme Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['dark', 'light'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => void updateAccountProfile({ theme: t })}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold border ${
                          user.theme === t
                            ? 'bg-[#FF6B61]/15 border-[#FF6B61] text-[#C9382F] dark:text-[#FF867E]'
                            : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {t === 'dark' ? 'Cinema Midnight' : 'Warm Light'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  Preferred Languages
                </p>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGES.map((lang) => {
                    const active = user.preferredLanguages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? user.preferredLanguages.filter((l) => l !== lang)
                            : [...user.preferredLanguages, lang];
                          if (next.length > 0) {
                            void updateAccountProfile({ preferredLanguages: next });
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                          active
                            ? 'bg-[#FF6B61]/15 border-[#FF6B61] text-[#C9382F] dark:text-[#FF867E]'
                            : 'bg-[#F6F4EF] dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2DFD7] dark:border-[#333946] space-y-3">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#D9B779]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                    Notification Preferences
                  </h3>
                </div>
                <p className="text-xs text-[#6A6E7A] dark:text-[#858B96]">
                  Optional updates are off by default so you only receive what matters.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(
                    [
                      ['bookingUpdates', 'Booking & ticket updates'],
                      ['movieReleases', 'New movie releases'],
                      ['favouriteMovieUpdates', 'Favourite movie updates'],
                      ['watchlistAlerts', 'Watchlist showtime alerts'],
                      ['cinemaUpdates', 'Cinema & IMAX format openings'],
                      ['recommendations', 'MoodMatch & Movie DNA picks'],
                      ['communityActivity', 'Squad & community activity'],
                      ['emailNotifications', 'Email digest notifications'],
                    ] as Array<[keyof NotificationPreferences, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] text-xs cursor-pointer"
                    >
                      <span className="text-[#1A1C22] dark:text-[#F3EEE5] font-medium">
                        {label}
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(user.notifications[key])}
                        onChange={(e) => void handleNotificationToggle(key, e.target.checked)}
                        className="accent-[#FF6B61] w-4 h-4"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ========== 4. PRIVACY TAB ========== */}
          {activeTab === 'privacy' && (
            <div
              data-testid="settings-panel-privacy"
              className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-6 space-y-4"
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Privacy &amp; Visibility Controls
                </h3>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1">
                  Control what other CineScope members can see on your profile.
                </p>
              </div>

              <div className="space-y-3">
                {(
                  [
                    ['profileVisibility', 'Profile Visibility', 'Allow others to view your cinema profile and bio'],
                    ['watchlistVisibility', 'Watchlist Visibility', 'Share your saved movies list'],
                    ['reviewsVisibility', 'Reviews & Ratings Visibility', 'Display your movie ratings publicly'],
                    ['diaryVisibility', 'Cinema Diary Visibility', 'Show your confirmed screening history'],
                  ] as Array<[keyof PrivacySettings, string, string]>
                ).map(([key, title, desc]) => (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946]"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                        {title}
                      </p>
                      <p className="text-[11px] text-[#6A6E7A] dark:text-[#858B96]">{desc}</p>
                    </div>
                    <div className="inline-flex rounded-lg p-0.5 bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946]">
                      {(['public', 'private'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => void handlePrivacyChange(key, mode)}
                          className={`px-3 py-1 rounded-md text-[11px] font-semibold capitalize ${
                            user.privacy[key] === mode
                              ? 'bg-[#FF6B61] text-white'
                              : 'text-[#6A6E7A] dark:text-[#858B96]'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========== 5. ACCOUNT & DELETION TAB ========== */}
          {activeTab === 'account' && (
            <div className="space-y-5" data-testid="settings-panel-account">
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-2 text-xs">
                <h3 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Account Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25]">
                    <p className="text-[#858B96]">Account ID</p>
                    <p className="font-mono text-[#1A1C22] dark:text-[#F3EEE5] truncate mt-0.5">
                      {user.id}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25]">
                    <p className="text-[#858B96]">Primary Email</p>
                    <p className="font-medium text-[#1A1C22] dark:text-[#F3EEE5] truncate mt-0.5">
                      {user.email}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25]">
                    <p className="text-[#858B96]">Joined</p>
                    <p className="font-medium text-[#1A1C22] dark:text-[#F3EEE5] mt-0.5">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Permanent Account Deletion */}
              <form
                onSubmit={handleDeleteAccountSubmit}
                className="rounded-2xl bg-[#FF6B61]/6 border border-[#FF6B61]/35 p-5 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#FF6B61] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#B42D24] dark:text-[#FFA29B]">
                      Delete CineScope Account Permanently
                    </h3>
                    <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
                      Deleting your account permanently removes your profile, watchlist, saved
                      preferences, active sessions, verification tokens, and stored booking records.
                      This action cannot be undone.
                    </p>
                  </div>
                </div>

                {deleteError && (
                  <div className="rounded-xl bg-[#FF6B61]/14 border border-[#FF6B61]/45 px-3.5 py-2 text-xs text-[#B42D24] dark:text-[#FFA29B]">
                    {deleteError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter your password"
                    data-testid="delete-account-password"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#FF6B61]/35 text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <input
                    type="text"
                    required
                    value={deletePhrase}
                    onChange={(e) => setDeletePhrase(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    data-testid="delete-account-phrase"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#FF6B61]/35 text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={deleteBusy}
                  data-testid="delete-account-submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[#C9382F] hover:bg-[#B22D25] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  {deleteBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>{deleteBusy ? 'Deleting account…' : 'Permanently Delete Account'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Platform & Data Diagnostics (preserves existing tools cleanly) */}
      <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDiagnostics((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between text-left"
        >
          <div>
            <p className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
              Platform Brand Assets, 3D Lab &amp; Data Diagnostics
            </p>
            <p className="text-[11px] text-[#6A6E7A] dark:text-[#858B96]">
              Inspect CineScope emblem variants, auditorium reconstruction tools, and live provider
              telemetry.
            </p>
          </div>
          {showDiagnostics ? (
            <ChevronUp className="w-4 h-4 text-[#858B96]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#858B96]" />
          )}
        </button>

        {showDiagnostics && (
          <div className="px-5 pb-6 space-y-6 border-t border-[#E2DFD7] dark:border-[#333946] pt-5">
            <LogoComparisonGallery />
            <DataAcquisitionDashboard
              snapshot={ingestionSnapshot}
              movies={movies}
              cinemas={cinemas}
              shows={shows}
              onTriggerSync={onTriggerSync}
            />
          </div>
        )}
      </div>
    </div>
  );
};
