import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import {
  api,
  AUTH_BACKDROP_URL,
  BRAND_MARK_URL,
  PRESET_AVATARS,
  setStoredToken,
} from '../lib/api';
import {
  isFirebaseConfigured,
  loginWithFirebaseEmail,
  loginWithFirebaseGoogle,
  registerWithFirebase,
} from '../lib/firebaseAuth';
import type { PublicUser } from '../types';
import { Avatar } from './Avatar';

interface AuthScreenProps {
  onAuthenticated: (user: PublicUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0].url);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState<{
    challengeToken: string;
    username: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [resetMode, setResetMode] = useState<'none' | 'request' | 'confirm'>('none');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetMethodHint, setResetMethodHint] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const firebaseEnabled = isFirebaseConfigured();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (twoFactorChallenge) {
      if (totpCode.trim().length < 4) {
        setError('Please enter your 6-digit authenticator code or backup code.');
        return;
      }
    } else if (mode === 'login') {
      if (!identifier.trim()) {
        setError('Please enter your email or username.');
        return;
      }
      if (identifier.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
    } else {
      const cleanUser = username.trim();
      const cleanEmail = email.trim();
      if (cleanUser.length < 2 || cleanUser.length > 24 || !/^[A-Za-z0-9_.\- ]+$/.test(cleanUser)) {
        setError('Username must be 2–24 characters using letters, numbers, spaces, dots, hyphens, or underscores.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
    }

    setLoading(true);
    try {
      if (twoFactorChallenge) {
        const res = await api.verifyLoginTwoFactor({
          challengeToken: twoFactorChallenge.challengeToken,
          code: totpCode.trim(),
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
        return;
      }

      if (mode === 'login') {
        if (firebaseEnabled && identifier.includes('@')) {
          try {
            const { idToken } = await loginWithFirebaseEmail(identifier.trim(), password);
            const res = await api.firebaseSession({ idToken });
            setStoredToken(res.token);
            onAuthenticated(res.user);
            return;
          } catch (fbErr) {
            // Fall back to server credential check in case account was created directly on backend
            try {
              const res = await api.login({ identifier: identifier.trim(), password });
              if (res.requiresTwoFactor && res.challengeToken) {
                setTwoFactorChallenge({
                  challengeToken: res.challengeToken,
                  username: res.username || identifier.trim(),
                });
                return;
              }
              if (res.token && res.user) {
                setStoredToken(res.token);
                onAuthenticated(res.user);
              }
              return;
            } catch {
              throw fbErr;
            }
          }
        }
        const res = await api.login({ identifier: identifier.trim(), password });
        if (res.requiresTwoFactor && res.challengeToken) {
          setTwoFactorChallenge({
            challengeToken: res.challengeToken,
            username: res.username || identifier.trim(),
          });
          return;
        }
        if (res.token && res.user) {
          setStoredToken(res.token);
          onAuthenticated(res.user);
        }
      } else {
        if (firebaseEnabled) {
          const { idToken } = await registerWithFirebase(email.trim(), password, username.trim());
          const res = await api.firebaseSession({
            idToken,
            username: username.trim(),
            avatarUrl: selectedAvatar,
          });
          setStoredToken(res.token);
          onAuthenticated(res.user);
          return;
        }
        const res = await api.register({
          username: username.trim(),
          email: email.trim(),
          password,
          avatarUrl: selectedAvatar,
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    try {
      const { idToken, displayName } = await loginWithFirebaseGoogle();
      const res = await api.firebaseSession({
        idToken,
        username: displayName || undefined,
        avatarUrl: selectedAvatar,
      });
      setStoredToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleRequestReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResetNotice(null);
    setLoading(true);
    try {
      const res = await api.requestPasswordReset(resetIdentifier.trim());
      setResetMethodHint(res.message);
      setResetMode('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to locate account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.confirmPasswordReset({
        identifier: resetIdentifier.trim(),
        resetCode: resetCode.trim(),
        newPassword: resetNewPassword,
      });
      setResetNotice(res.message);
      setResetMode('none');
      setMode('login');
      setIdentifier(resetIdentifier.trim());
      setPassword('');
      setResetCode('');
      setResetNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#111214] text-[#F2F3F5] grid lg:grid-cols-12">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden border-r border-white/[0.06] flex-col justify-between p-12 bg-[#111214]">
        {!backdropFailed && (
          <img
            src={AUTH_BACKDROP_URL}
            alt="NEXORA spatial architecture"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-70"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111214] via-[#111214]/45 to-[#111214]/65" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#1B1C21] border border-white/10 flex items-center justify-center shrink-0">
            {!logoFailed ? (
              <img
                src={BRAND_MARK_URL}
                alt="NEXORA CHAT emblem"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display font-bold text-lg text-[#6D5DF6]">N</span>
            )}
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-white">
            NEXORA CHAT
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h1 className="font-display text-4xl xl:text-5xl font-bold tracking-tight leading-[1.12] text-white [text-wrap:balance]">
            Your Community. Your Space.
          </h1>
          <p className="text-base text-zinc-300 leading-relaxed max-w-lg">
            Organize focused servers, manage text channels with clear permissions, collaborate in real time, and customize your presence.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/10 text-sm">
            <div>
              <p className="font-display font-semibold text-white">Structured Channels</p>
              <p className="text-zinc-400 mt-1 text-xs leading-relaxed">
                Dedicated rooms with role-based posting controls.
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Real-Time Sync</p>
              <p className="text-zinc-400 mt-1 text-xs leading-relaxed">
                Instant messages, replies, reactions, and image sharing.
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Direct Connections</p>
              <p className="text-zinc-400 mt-1 text-xs leading-relaxed">
                Friend requests, presence status, and private threads.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-zinc-400">
          <ShieldCheck className="w-4 h-4 text-[#6D5DF6]" />
          <span>Authenticated WebSocket messaging and persistent server storage</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-[#141519]">
        <div className="w-full max-w-md space-y-7">
          <div className="flex lg:hidden items-center gap-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#1B1C21] border border-white/10 shrink-0">
              <img
                src={BRAND_MARK_URL}
                alt="NEXORA CHAT"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="font-display font-bold text-lg text-white">NEXORA CHAT</div>
              <div className="text-xs text-zinc-400">Your Community. Your Space.</div>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-zinc-400">
              {mode === 'login'
                ? 'Sign in to rejoin your servers and direct messages.'
                : 'Set up your Nexora profile to create or join communities.'}
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#1B1C21] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#262830] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#262830] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Register
            </button>
          </div>

          {resetNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-sm leading-snug">
              {resetNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-sm leading-snug"
            >
              {error}
            </div>
          )}

          {resetMode !== 'none' ? (
            <form
              onSubmit={resetMode === 'request' ? handleRequestReset : handleConfirmReset}
              className="space-y-4 rounded-2xl bg-[#1B1C21] border border-white/10 p-5"
            >
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-white">Reset Account Password</h3>
                <p className="text-xs text-zinc-400">
                  {resetMode === 'request'
                    ? 'Verify using Two-Factor Authentication or a one-time reset token issued by the NEXORA Platform Owner.'
                    : resetMethodHint}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">
                  Email, Username, or NEXORA ID
                </label>
                <input
                  type="text"
                  required
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="username or NXR-12345"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#141519] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              {resetMode === 'confirm' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      6-Digit 2FA Code / Backup Code / Owner Reset Token
                    </label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456 or NXRP-XXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#141519] border border-white/10 text-sm font-mono uppercase text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">New Password (6+ chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#141519] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode('none');
                    setError(null);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#141519] border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{resetMode === 'request' ? 'Verify Account' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {twoFactorChallenge ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#6D5DF6]/10 border border-[#6D5DF6]/30 text-xs text-zinc-200 space-y-1">
                  <div className="font-semibold text-white">Two-Factor Authentication Required</div>
                  <div className="text-zinc-300">
                    Signing in as <strong>{twoFactorChallenge.username}</strong>. Enter the 6-digit code from your authenticator app or an unused backup code.
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="totp-code" className="block text-xs font-medium text-zinc-300">
                    Authenticator or Backup Code
                  </label>
                  <input
                    id="totp-code"
                    type="text"
                    required
                    autoFocus
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm font-mono-tabular tracking-widest text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                  />
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTwoFactorChallenge(null);
                      setTotpCode('');
                      setError(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white font-medium text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Verify & Sign In</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
            {mode === 'register' ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-zinc-300">
                      Starter Avatar
                    </label>
                    <span className="text-[11px] text-zinc-400">
                      Custom uploads available in Premium Store
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {PRESET_AVATARS.map((preset) => {
                      const active = selectedAvatar === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setSelectedAvatar(preset.url)}
                          title={preset.label}
                          className={`relative rounded-full p-0.5 transition-transform cursor-pointer ${
                            active
                              ? 'ring-2 ring-[#6D5DF6] scale-105'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          <Avatar src={preset.url} username={preset.label} size="lg" />
                          {active && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#6D5DF6] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 text-white" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-username" className="block text-xs font-medium text-zinc-300">
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alex_morgan"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] focus:ring-2 focus:ring-[#6D5DF6]/25"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-email" className="block text-xs font-medium text-zinc-300">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] focus:ring-2 focus:ring-[#6D5DF6]/25"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="login-id" className="block text-xs font-medium text-zinc-300">
                  Email or Username
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your email or username"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] focus:ring-2 focus:ring-[#6D5DF6]/25"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-300">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-[#1B1C21] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] focus:ring-2 focus:ring-[#6D5DF6]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-200 rounded-lg cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'login' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setResetIdentifier(identifier);
                      setResetMode('request');
                      setError(null);
                      setResetNotice(null);
                    }}
                    className="text-xs text-[#22D3EE] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:from-[#7A6BF8] hover:to-[#4B8FF8] text-white font-medium text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
                </>
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In to NEXORA' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {firebaseEnabled && (
              <>
                <div className="relative py-2 flex items-center">
                  <div className="flex-1 border-t border-white/10" />
                  <span className="px-3 text-[11px] text-zinc-500">or</span>
                  <div className="flex-1 border-t border-white/10" />
                </div>

                <button
                  type="button"
                  disabled={loading || googleLoading}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#1B1C21] hover:bg-[#23252C] border border-white/10 text-zinc-100 font-medium text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#8E82FF]" />
                  ) : (
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4 h-4 shrink-0">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>
              </>
            )}
              </>
            )}
          </form>
          )}
        </div>
      </div>
    </div>
  );
}
