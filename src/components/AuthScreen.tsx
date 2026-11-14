import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2, Check, Download, X } from 'lucide-react';
import { auth } from '../firebase';
import { signInWithCustomToken } from 'firebase/auth';
import SumoraLogo from './SumoraLogo';
import { getApiUrl } from '../utils/api';
import { Capacitor } from '@capacitor/core';

interface AuthScreenProps {
  onLoginSuccess: (data?: any) => void;
  authSessionError?: string | null;
}

type AuthMode = 'login' | 'signup' | 'signup_otp' | 'forgot_password_request' | 'forgot_password_verify' | 'forgot_password_reset';

export default function AuthScreen({ onLoginSuccess, authSessionError }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authSessionError) {
      setError(authSessionError);
    }
  }, [authSessionError]);

  // Login State
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Signup State
  const [signupUsername, setSignupUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [signupOtp, setSignupOtp] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot Password State
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState('');
  const [forgotPasswordNewPassword, setForgotPasswordNewPassword] = useState('');
  const [forgotPasswordConfirmPassword, setForgotPasswordConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showNewConfirmPassword, setShowNewConfirmPassword] = useState(false);

  // Resend OTP Cooldown Timer (seconds)
  const [resendCooldown, setResendCooldown] = useState(0);

  // Username validation state
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle');
  const [usernameFeedback, setUsernameFeedback] = useState<string | null>(null);
  const [devOtpNotice, setDevOtpNotice] = useState<string | null>(null);

  // Email validation state
  const [emailStatus, setEmailStatus] = useState<'idle' | 'checking' | 'registered' | 'available' | 'invalid'>('idle');
  const [showEmailRegisteredPopup, setShowEmailRegisteredPopup] = useState(false);
  const [showTopAlert, setShowTopAlert] = useState(false);

  const checkStrongPassword = (pw: string): { valid: boolean; reason?: string } => {
    if (pw.length < 8) return { valid: false, reason: 'कम से कम 8 अक्षर आवश्यक हैं (Min 8 characters)' };
    if (pw.length > 128) return { valid: false, reason: 'पासवर्ड 128 अक्षरों से अधिक नहीं हो सकता (Max 128 chars)' };
    if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) {
      return { valid: false, reason: 'अक्षर और नंबर दोनों शामिल करें (Include letters & numbers)' };
    }
    const common = new Set([
      'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
      'qwerty123', 'qwertyui', 'abc12345', 'welcome1', 'welcome123', 'admin123',
      'sumora123', 'iloveyou', 'letmein1', 'football1', 'monkey123', 'aaaaaaaa'
    ]);
    if (common.has(pw.toLowerCase())) {
      return { valid: false, reason: 'यह पासवर्ड बहुत कमजोर है (Password is too common)' };
    }
    return { valid: true };
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Web-only App download banner states
  const [showDownloadBanner, setShowDownloadBanner] = useState(false);

  useEffect(() => {
    const isMobileApk = typeof window !== 'undefined' && (
      window.location.origin.includes('capacitor://') || 
      (window.location.origin.includes('localhost') && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))
    );
    const isNativeApp = isMobileApk || Capacitor.isNativePlatform();
    if (typeof window !== 'undefined' && !isNativeApp) {
      const timer = setTimeout(() => {
        setShowDownloadBanner(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Debounced username check with stale-request abort guard
  useEffect(() => {
    if (mode !== 'signup') return;

    const clean = signupUsername.trim().toLowerCase();
    if (clean.length < 3) {
      setUsernameStatus('idle');
      setUsernameFeedback(null);
      return;
    }

    const controller = new AbortController();
    setUsernameStatus('checking');
    setUsernameFeedback(null);

    const timer = setTimeout(async () => {
      try {
        const url = getApiUrl('/api/auth/check-username');
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          signal: controller.signal,
          body: JSON.stringify({ username: clean })
        });

        const contentType = response.headers.get("content-type");
        if (!response.ok || (contentType && contentType.includes("text/html"))) {
          if (!controller.signal.aborted) {
            setUsernameStatus('error');
            setUsernameFeedback('सर्वर से यूज़रनेम चेक नहीं हो पाया (Could not verify username)');
          }
          return;
        }

        const data = await response.json();
        if (controller.signal.aborted) return;

        if (data.available === true) {
          setUsernameStatus('available');
          setUsernameFeedback(null);
        } else {
          setUsernameStatus('taken');
          setUsernameFeedback(data.error || 'यह यूज़रनेम पहले से मौजूद है (Username already taken)');
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || controller.signal.aborted) return;
        console.warn(`[Username check notice]:`, e?.message || e);
        setUsernameStatus('error');
        setUsernameFeedback('नेटवर्क त्रुटि: यूज़रनेम चेक नहीं हो सका (Network error)');
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [signupUsername, mode]);

  // Local validation of email format (no real-time backend check)
  useEffect(() => {
    if (mode !== 'signup') return;
    
    if (!signupEmail) {
      setEmailStatus('idle');
      return;
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(signupEmail)) {
      setEmailStatus('invalid');
    } else {
      setEmailStatus('available');
    }
    setShowTopAlert(false);
  }, [signupEmail, mode]);

  const handleLogin = async () => {
    const cleanId = loginIdentifier.trim();
    if (!cleanId || !loginPassword) {
      setError("Please enter your username/email and password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const url = getApiUrl('/api/auth/login');
      console.log(`[handleLogin] Requesting URL: ${url}`);
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          identifier: cleanId,
          password: loginPassword
        })
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Unable to connect to login server. Please refresh the page and try again.");
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess(data);
      }
    } catch (err: any) {
      console.error("[handleLogin] Error:", err);
      if (err.message === "Failed to fetch") {
         setError("Network error: Server connection failed. Please check your internet connection or reload the app.");
      } else {
         setError(err.message || "Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    const cleanUser = signupUsername.trim().toLowerCase();
    const cleanEmail = signupEmail.trim().toLowerCase();
    if (!cleanUser || cleanUser.length < 3) {
      setError("Please choose a valid username (at least 3 characters).");
      return;
    }
    if (usernameStatus === 'taken') {
      setError("This username is already taken. Please choose another username.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    const pwStatus = checkStrongPassword(signupPassword);
    if (!pwStatus.valid) {
      setError(pwStatus.reason || "Please choose a stronger password.");
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }
    setError(null);
    setSuccessBanner(null);
    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/api/auth/request-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: cleanEmail,
          isSignup: true,
          username: cleanUser,
          password: signupPassword,
          confirmPassword: signupConfirmPassword
        })
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Unable to connect to server. Please refresh the page and try again.");
      }

      const data = await response.json();
      if (!response.ok) {
        if (data.error === "USERNAME_TAKEN" || data.message?.includes("username is already taken")) {
          setUsernameStatus('taken');
          setUsernameFeedback('यह यूज़रनेम पहले से मौजूद है (Username already taken)');
          setError("This username is already taken. Please choose another username.");
          return;
        }
        if (data.error === "ALREADY_REGISTERED" || (response.status === 400 && (data.error?.includes("already registered") || data.message?.includes("already have an account") || data.error?.includes("already have an account")))) {
          setEmailStatus('registered');
          setShowTopAlert(true);
          setError("इस ईमेल से पहले से अकाउंट बना हुआ है। कृपया नीचे 'Sign in' से लॉगिन करें।");
          return;
        }
        throw new Error(data.error || 'Failed to request OTP');
      }

      if (data.devOtp) {
        setDevOtpNotice(data.devOtp);
      } else {
        setDevOtpNotice(null);
      }

      setResendCooldown(60);
      setMode('signup_otp');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!signupOtp || signupOtp.length !== 6) {
      setError("Please enter a valid 6-digit code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/api/auth/verify-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: signupEmail.trim().toLowerCase(),
          otp: signupOtp.trim(),
          isSignup: true,
          username: signupUsername.trim().toLowerCase(),
          password: signupPassword,
          confirmPassword: signupConfirmPassword
        })
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Unable to connect to server. Please refresh the page and try again.");
      }

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to verify OTP');

      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess(data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const parseJsonResponse = async (response: Response) => {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      throw new Error("Unable to connect to server. Please refresh the page and try again.");
    }
    const text = await response.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      throw new Error("Invalid server response. Please try again.");
    }
  };

  const handleForgotPasswordRequest = async () => {
    const cleanEmail = forgotPasswordEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid registered email address.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/api/auth/forgot-password/request'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, identifier: cleanEmail })
      });

      const data = await parseJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to request reset code');
      }

      setResendCooldown(60);
      setMode('forgot_password_verify');
    } catch (err: any) {
      setError(err.message === "Failed to fetch" ? "Network error: Server connection failed." : (err.message || "Failed to send OTP"));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordVerify = async () => {
    if (!forgotPasswordOtp || forgotPasswordOtp.length !== 6) {
      setError("Please enter a valid 6-digit code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const cleanEmail = forgotPasswordEmail.trim().toLowerCase();
      const response = await fetch(getApiUrl('/api/auth/forgot-password/verify-otp-only'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: cleanEmail,
          identifier: cleanEmail,
          otp: forgotPasswordOtp.trim()
        })
      });

      const data = await parseJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to verify code');
      }

      setMode('forgot_password_reset');
    } catch (err: any) {
      setError(err.message === "Failed to fetch" ? "Network error: Server connection failed." : (err.message || "Failed to verify OTP"));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordReset = async () => {
    const pwStatus = checkStrongPassword(forgotPasswordNewPassword);
    if (!pwStatus.valid) {
      setError(pwStatus.reason || "Please choose a stronger password.");
      return;
    }
    if (forgotPasswordNewPassword !== forgotPasswordConfirmPassword) {
      setError("New password and Confirm password do not match.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const cleanEmail = forgotPasswordEmail.trim().toLowerCase();
      const response = await fetch(getApiUrl('/api/auth/forgot-password/reset'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: cleanEmail,
          identifier: cleanEmail,
          otp: forgotPasswordOtp.trim(),
          newPassword: forgotPasswordNewPassword,
          confirmNewPassword: forgotPasswordConfirmPassword
        })
      });

      const data = await parseJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to reset password');
      }

      // Strictly do NOT auto-login after reset: redirect back to Login screen
      setLoginIdentifier(cleanEmail);
      setLoginPassword('');
      setForgotPasswordEmail('');
      setForgotPasswordOtp('');
      setForgotPasswordNewPassword('');
      setForgotPasswordConfirmPassword('');
      setSuccessBanner("पासवर्ड सफलतापूर्वक बदल गया है! कृपया नए पासवर्ड से लॉगिन करें। (Password updated! Please log in with your new password.)");
      setMode('login');
    } catch (err: any) {
      setError(err.message === "Failed to fetch" ? "Network error: Server connection failed." : (err.message || "Failed to reset password"));
    } finally {
      setLoading(false);
    }
  };

  const [showPassword, setShowPassword] = useState(false);

  // Render helpers
  const renderHeader = (title: string, onBack: () => void) => (
    <div className="flex items-center p-4 border-b border-zinc-800">
      <button type="button" onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-zinc-800 transition-colors">
        <ArrowLeft className="w-6 h-6 text-white" />
      </button>
      <div className="flex-1" />
    </div>
  );

  return (
    <div className="fixed inset-0 bg-[#000000] z-[9999] flex flex-col text-white max-w-lg mx-auto md:border md:border-zinc-800 overflow-hidden">
      <AnimatePresence>
        {showTopAlert && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-4 left-6 right-6 z-[10000] bg-[#121212]/95 border border-purple-500/40 rounded-xl p-3.5 shadow-[0_8px_30px_rgb(0,0,0,0.5)] backdrop-blur-md flex items-center gap-3"
          >
            <div className="w-8 h-8 bg-purple-900/30 border border-purple-500/50 rounded-full flex items-center justify-center text-purple-400 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white text-xs font-semibold">You already have an account!</p>
              <p className="text-zinc-400 text-[10px]">Please sign in using your existing details.</p>
            </div>
            {mode === 'signup' ? (
              <button
                type="button"
                onClick={() => {
                  setShowTopAlert(false);
                  setMode('login');
                  setLoginIdentifier(signupEmail);
                }}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-1.5 px-3 rounded-lg text-[10px] transition-colors whitespace-nowrap"
              >
                Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowTopAlert(false)}
                className="text-zinc-400 hover:text-white font-bold text-sm px-2 py-1"
              >
                ✕
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait">
        
        {/* LOGIN SCREEN */}
        {mode === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col px-6 pb-6 relative h-full justify-between overflow-y-auto"
          >
            <div className="w-full pt-4 shrink-0" />
            <div className="flex-1 flex flex-col items-center justify-center max-w-sm mx-auto w-full">
              <SumoraLogo className="w-20 h-20 mb-6 text-white" />

              {/* Mode Toggle Tabs */}
              <div className="w-full flex rounded-xl bg-zinc-900/90 p-1 border border-zinc-800 mb-6">
                <button
                  type="button"
                  onClick={() => { setError(null); setMode('login'); }}
                  className="flex-1 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer bg-purple-600 text-white shadow-md"
                >
                  Sign In / लॉग इन
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setMode('signup'); }}
                  className="flex-1 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer text-zinc-400 hover:text-white"
                >
                  Create Account / नया खाता
                </button>
              </div>
              
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!loading && loginIdentifier.trim() && loginPassword) {
                    handleLogin();
                  }
                }}
                className="w-full space-y-4"
              >
                {successBanner && (
                  <div className="bg-green-950/50 border border-green-500/40 rounded-xl p-3 flex items-start gap-2.5 text-green-300 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                    <span>{successBanner}</span>
                  </div>
                )}

                <input
                  type="text"
                  value={loginIdentifier}
                  onChange={(e) => { setLoginIdentifier(e.target.value); setError(null); }}
                  placeholder="Username or email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-purple-600 transition-colors"
                />

                <div className="relative">
                  <input
                    type={showLoginPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={(e) => { setLoginPassword(e.target.value); setError(null); }}
                    placeholder="Password"
                    className="w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 pr-12 text-white placeholder-zinc-500 focus:outline-none focus:border-purple-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                  >
                    {showLoginPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {error && <p className="text-red-500 text-sm">{error}</p>}

                <button
                  type="submit"
                  disabled={loading || !loginIdentifier.trim() || !loginPassword}
                  className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-2 cursor-pointer"
                >
                  {loading ? 'Logging in...' : 'Log in / लॉग इन करें'}
                </button>

                <div className="flex justify-center mt-4">
                  <button
                    type="button"
                    onClick={() => { setError(null); setSuccessBanner(null); setMode('forgot_password_request'); }}
                    className="text-zinc-300 text-sm font-semibold hover:text-white cursor-pointer"
                  >
                    Forgot password? / पासवर्ड भूल गए?
                  </button>
                </div>
              </form>
            </div>

            <div className="w-full flex flex-col items-center pb-safe pt-4">
              <div className="flex items-center gap-1.5 mt-6 text-zinc-500 text-sm font-medium">
                <span>vedoworld</span>
              </div>
            </div>
          </motion.div>
        )}

        {/* UNIFIED SIGNUP SCREEN */}
        {mode === 'signup' && (
          <motion.div
            key="signup"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col px-6 pb-6 relative h-full justify-between bg-[#000000] overflow-y-auto"
          >
            <div className="flex-1 flex flex-col items-center justify-center pt-6 max-w-sm mx-auto w-full">
              <SumoraLogo className="w-20 h-20 mb-6 text-white" />

              {/* Mode Toggle Tabs */}
              <div className="w-full flex rounded-xl bg-zinc-900/90 p-1 border border-zinc-800 mb-6">
                <button
                  type="button"
                  onClick={() => { setError(null); setMode('login'); }}
                  className="flex-1 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer text-zinc-400 hover:text-white"
                >
                  Sign In / लॉग इन
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setMode('signup'); }}
                  className="flex-1 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer bg-purple-600 text-white shadow-md"
                >
                  Create Account / नया खाता
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    !loading &&
                    signupUsername.length >= 3 &&
                    usernameStatus === 'available' &&
                    checkStrongPassword(signupPassword).valid &&
                    signupPassword === signupConfirmPassword &&
                    emailStatus === 'available'
                  ) {
                    handleRequestOtp();
                  }
                }}
                className="w-full space-y-4"
              >
                {/* 1. Username Input with Green Checkmark / Red X */}
                <div className="space-y-1">
                  <div className="relative">
                    <input
                      type="text"
                      value={signupUsername}
                      onChange={(e) => {
                        const val = e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '');
                        setSignupUsername(val);
                        setError(null);
                      }}
                      placeholder="Choose unique username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      className={`w-full bg-[#121212] border ${
                        signupUsername.length === 0
                          ? 'border-zinc-800'
                          : signupUsername.length < 3
                          ? 'border-zinc-700'
                          : usernameStatus === 'taken' || usernameStatus === 'error'
                          ? 'border-red-500 focus:border-red-500'
                          : usernameStatus === 'available'
                          ? 'border-green-500 focus:border-green-500'
                          : 'border-zinc-800'
                      } rounded-xl px-4 py-3.5 pr-12 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                      maxLength={20}
                    />
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center" aria-live="polite">
                      {usernameStatus === 'checking' && (
                        <div className="w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" title="Checking availability" />
                      )}
                      {signupUsername.length >= 3 && usernameStatus === 'available' && (
                        <div data-testid="username-available-icon" className="w-6 h-6 rounded-full bg-green-500/20 border border-green-500 flex items-center justify-center shadow-[0_0_8px_rgba(34,197,94,0.35)]">
                          <Check className="w-4 h-4 text-green-400 stroke-[3]" />
                        </div>
                      )}
                      {signupUsername.length >= 3 && (usernameStatus === 'taken' || usernameStatus === 'error') && (
                        <div data-testid="username-taken-icon" className="w-6 h-6 rounded-full bg-red-500/20 border border-red-500 flex items-center justify-center shadow-[0_0_8px_rgba(239,68,68,0.35)]">
                          <X className="w-4 h-4 text-red-400 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  </div>

                  {signupUsername.length > 0 && signupUsername.length < 3 && (
                    <p className="text-zinc-500 text-[11px] pl-1">Username must be at least 3 characters (a-z, 0-9, _, .)</p>
                  )}
                  {signupUsername.length >= 3 && usernameStatus === 'checking' && (
                    <p className="text-zinc-400 text-[11px] pl-1 animate-pulse">डेटाबेस में यूज़रनेम जांचा जा रहा है...</p>
                  )}
                  {signupUsername.length >= 3 && usernameStatus === 'available' && (
                    <div className="flex items-center gap-1.5 text-green-400 text-xs font-semibold pl-1">
                      <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                      <span>Username available / यह यूज़रनेम उपलब्ध है</span>
                    </div>
                  )}
                  {signupUsername.length >= 3 && usernameStatus === 'taken' && (
                    <div className="flex items-center gap-1.5 text-red-400 text-xs font-semibold pl-1">
                      <X className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                      <span>{usernameFeedback || 'यह यूज़रनेम पहले से मौजूद है (Username already taken)'}</span>
                    </div>
                  )}
                  {signupUsername.length >= 3 && usernameStatus === 'error' && (
                    <div className="flex items-center gap-1.5 text-red-400 text-xs font-semibold pl-1">
                      <X className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                      <span>{usernameFeedback || 'यूज़रनेम जांच नहीं हो सका'}</span>
                    </div>
                  )}
                </div>

                {/* 2. Email Input */}
                <div className="space-y-1">
                  <div className="relative">
                    <input
                      type="email"
                      value={signupEmail}
                      onChange={(e) => { setSignupEmail(e.target.value); setError(null); }}
                      placeholder="Email address"
                      autoCapitalize="none"
                      className={`w-full bg-[#121212] border ${
                        signupEmail.length === 0
                          ? 'border-zinc-800'
                          : emailStatus === 'invalid' || emailStatus === 'registered'
                          ? 'border-red-500 focus:border-red-500'
                          : emailStatus === 'available'
                          ? 'border-green-500 focus:border-green-500'
                          : 'border-zinc-800'
                      } rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                    />
                  </div>
                  {signupEmail.length > 0 && emailStatus === 'invalid' && (
                    <p className="text-red-400 text-[11px] pl-1">Please enter a valid email address</p>
                  )}
                </div>

                {/* 3. Strong Password Input */}
                <div className="space-y-1">
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={signupPassword}
                      onChange={(e) => { setSignupPassword(e.target.value); setError(null); }}
                      placeholder="Password (min 8 chars, letters + numbers)"
                      className={`w-full bg-[#121212] border ${
                        signupPassword.length === 0
                          ? 'border-zinc-800'
                          : !checkStrongPassword(signupPassword).valid
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-green-500 focus:border-green-500'
                      } rounded-xl px-4 py-3.5 pr-12 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {signupPassword.length > 0 && !checkStrongPassword(signupPassword).valid && (
                    <p className="text-red-400 text-[11px] pl-1">{checkStrongPassword(signupPassword).reason}</p>
                  )}
                  {signupPassword.length > 0 && checkStrongPassword(signupPassword).valid && (
                    <p className="text-green-400 text-[11px] pl-1">Strong password / मजबूत पासवर्ड</p>
                  )}
                </div>

                {/* 4. Confirm Password Input */}
                <div className="space-y-1">
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={signupConfirmPassword}
                      onChange={(e) => { setSignupConfirmPassword(e.target.value); setError(null); }}
                      placeholder="Confirm password"
                      className={`w-full bg-[#121212] border ${
                        signupConfirmPassword.length === 0
                          ? 'border-zinc-800'
                          : signupConfirmPassword !== signupPassword
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-green-500 focus:border-green-500'
                      } rounded-xl px-4 py-3.5 pr-12 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {signupConfirmPassword.length > 0 && signupConfirmPassword !== signupPassword && (
                    <p className="text-red-400 text-[11px] pl-1">Passwords do not match / पासवर्ड मेल नहीं खा रहे हैं</p>
                  )}
                  {signupConfirmPassword.length > 0 && signupConfirmPassword === signupPassword && (
                    <p className="text-green-400 text-[11px] pl-1">Passwords match / पासवर्ड समान हैं</p>
                  )}
                </div>

                {error && <p className="text-red-500 text-sm text-center">{error}</p>}

                {/* Create Account Button */}
                <button
                  type="submit"
                  disabled={
                    loading ||
                    signupUsername.length < 3 ||
                    usernameStatus !== 'available' ||
                    !checkStrongPassword(signupPassword).valid ||
                    signupPassword !== signupConfirmPassword ||
                    emailStatus !== 'available'
                  }
                  className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-40 mt-2 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-900/30"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Sending OTP to email...</span>
                    </>
                  ) : (
                    <span>Create account / खाता बनाएं</span>
                  )}
                </button>
              </form>
            </div>

            {/* Already have an account Arrow & Link */}
            <div className="w-full flex flex-col items-center pb-safe pt-4">
              {emailStatus === 'registered' && (
                <motion.div
                  initial={{ y: -5, opacity: 0 }}
                  animate={{ y: [0, 5, 0], opacity: 1 }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className="flex flex-col items-center text-purple-400 mb-3 text-center px-4"
                >
                  <span className="text-[10px] font-bold tracking-wider uppercase mb-1">
                    You already have an account! Sign in from here
                  </span>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 13l-7 7-7-7m14-6l-7 7-7-7" />
                  </svg>
                </motion.div>
              )}
              <div className="text-center mb-4 max-w-xs">
                <p className="text-zinc-400 text-xs leading-relaxed">
                  क्या आपके पास पहले से ही अकाउंट है? तो यहाँ से साइन इन करें।
                </p>
                <p className="text-purple-400 text-[10px] font-semibold mt-1">
                  Already have an account? Sign in from here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setError(null); setMode('login'); }}
                className="w-full bg-transparent border border-[#9333ea] text-[#9333ea] font-bold py-3.5 rounded-full transition-colors hover:bg-purple-950/20"
              >
                Sign in
              </button>
              <div className="flex items-center gap-1.5 mt-6 text-zinc-500 text-sm font-medium">
                <span>vedoworld</span>
              </div>
            </div>
          </motion.div>
        )}

        {/* SIGNUP - OTP SCREEN */}
        {mode === 'signup_otp' && (
          <motion.div
            key="signup_otp"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Email verification', () => { setError(null); setMode('signup'); })}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!loading && signupOtp.length === 6) handleVerifyOtp();
              }}
              className="flex-1 px-6 pt-4"
            >
              <h2 className="text-2xl font-bold mb-2">Verify your email</h2>
              <p className="text-zinc-400 text-sm mb-2 leading-relaxed">
                Enter the 6-digit verification code sent to <span className="font-bold text-white">{signupEmail}</span> for username <span className="font-bold text-purple-400">@{signupUsername}</span>.
              </p>
              <p className="text-zinc-500 text-xs mb-6">
                Code expires in 10 minutes. Max 5 verification attempts allowed.
              </p>

              {devOtpNotice && (
                <div className="mb-5 p-3.5 bg-purple-950/40 border border-purple-500/40 rounded-xl text-purple-200 text-xs">
                  <p className="font-bold mb-1 flex items-center gap-1.5 text-white">
                    <span>Development Preview Code:</span>
                  </p>
                  <p className="text-zinc-300">
                    Your test OTP is:{" "}
                    <span className="font-mono font-bold text-green-400 text-base bg-black/80 px-2.5 py-0.5 rounded border border-green-500/40 inline-block mt-1">
                      {devOtpNotice}
                    </span>
                  </p>
                </div>
              )}

              <input
                type="text"
                value={signupOtp}
                onChange={(e) => { setSignupOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                placeholder="6-digit code"
                maxLength={6}
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-2xl tracking-[0.25em] font-mono text-center placeholder-zinc-500 focus:outline-none focus:border-purple-600 transition-colors"
                autoFocus
              />

              {error && <p className="text-red-500 text-sm mt-3 text-center">{error}</p>}

              <button
                type="submit"
                disabled={loading || signupOtp.length !== 6}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6 cursor-pointer shadow-lg shadow-purple-900/30"
              >
                {loading ? 'Verifying & Creating Account...' : 'Verify & Activate Account / खाता सक्रिय करें'}
              </button>

              <div className="flex justify-center mt-4">
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={loading || resendCooldown > 0}
                  className="text-[#9333ea] text-sm font-semibold hover:text-purple-400 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : "Didn't get the code? Resend OTP"}
                </button>
              </div>
            </form>
          </motion.div>
        )}

        {/* FORGOT PASSWORD REQUEST SCREEN */}
        {mode === 'forgot_password_request' && (
          <motion.div
            key="forgot_password_request"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Forgot password', () => { setError(null); setMode('login'); })}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!loading && forgotPasswordEmail.trim()) handleForgotPasswordRequest();
              }}
              className="flex-1 px-6 pt-4"
            >
              <h2 className="text-2xl font-bold mb-2">Reset your password</h2>
              <p className="text-zinc-400 text-sm mb-6">
                अपना रजिस्टर्ड ईमेल दर्ज करें। यदि आपका अकाउंट इस ईमेल से बना होगा तो OTP भेजा जाएगा।
              </p>
              <input
                type="email"
                value={forgotPasswordEmail}
                onChange={(e) => { setForgotPasswordEmail(e.target.value); setError(null); }}
                placeholder="Registered email address"
                autoCapitalize="none"
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-base placeholder-zinc-500 focus:outline-none focus:border-purple-600 transition-colors"
                autoFocus
              />
              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}
              <button
                type="submit"
                disabled={loading || !forgotPasswordEmail.trim()}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6 cursor-pointer"
              >
                {loading ? 'Sending verification code...' : 'Send Reset OTP / OTP भेजें'}
              </button>
            </form>
          </motion.div>
        )}

        {/* FORGOT PASSWORD VERIFY SCREEN */}
        {mode === 'forgot_password_verify' && (
          <motion.div
            key="forgot_password_verify"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Enter reset code', () => { setError(null); setMode('forgot_password_request'); })}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!loading && forgotPasswordOtp.length === 6) handleForgotPasswordVerify();
              }}
              className="flex-1 px-6 pt-4"
            >
              <h2 className="text-2xl font-bold mb-2">Verify your email</h2>
              <p className="text-zinc-400 text-sm mb-2 leading-relaxed">
                हमने आपके रजिस्टर्ड ईमेल <span className="font-bold text-white">{forgotPasswordEmail}</span> पर 6 अंकों का वेरिफिकेशन कोड भेजा है।
              </p>
              <p className="text-zinc-500 text-xs mb-6">
                Code expires in 10 minutes and can be used only once.
              </p>
              <input
                type="text"
                value={forgotPasswordOtp}
                onChange={(e) => { setForgotPasswordOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                placeholder="6-digit OTP"
                maxLength={6}
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-2xl tracking-[0.25em] font-mono text-center placeholder-zinc-500 focus:outline-none focus:border-purple-600 transition-colors"
                autoFocus
              />
              {error && <p className="text-red-500 text-sm mt-3 text-center">{error}</p>}
              <button
                type="submit"
                disabled={loading || forgotPasswordOtp.length !== 6}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6 cursor-pointer"
              >
                {loading ? 'Verifying...' : 'Verify OTP / सत्यापित करें'}
              </button>
              <div className="flex justify-center mt-4">
                <button
                  type="button"
                  onClick={handleForgotPasswordRequest}
                  disabled={loading || resendCooldown > 0}
                  className="text-[#9333ea] text-sm font-semibold hover:text-purple-400 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          </motion.div>
        )}

        {/* FORGOT PASSWORD RESET SCREEN */}
        {mode === 'forgot_password_reset' && (
          <motion.div
            key="forgot_password_reset"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Create new password', () => { setError(null); setMode('forgot_password_verify'); })}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  !loading &&
                  checkStrongPassword(forgotPasswordNewPassword).valid &&
                  forgotPasswordNewPassword === forgotPasswordConfirmPassword
                ) {
                  handleForgotPasswordReset();
                }
              }}
              className="flex-1 px-6 pt-4 space-y-5"
            >
              <div>
                <h2 className="text-2xl font-bold mb-2">Create new password</h2>
                <p className="text-zinc-400 text-sm">
                  OTP verified. Choose a strong new password and confirm it below. All other sessions will be logged out.
                </p>
              </div>

              <div className="space-y-1">
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={forgotPasswordNewPassword}
                    onChange={(e) => { setForgotPasswordNewPassword(e.target.value); setError(null); }}
                    placeholder="New password (min 8 chars, letters + numbers)"
                    className={`w-full bg-black border ${
                      forgotPasswordNewPassword.length === 0
                        ? 'border-zinc-800'
                        : !checkStrongPassword(forgotPasswordNewPassword).valid
                        ? 'border-red-500'
                        : 'border-green-500'
                    } rounded-xl px-4 py-4 pr-12 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                  >
                    {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {forgotPasswordNewPassword.length > 0 && !checkStrongPassword(forgotPasswordNewPassword).valid && (
                  <p className="text-red-400 text-[11px] pl-1">{checkStrongPassword(forgotPasswordNewPassword).reason}</p>
                )}
              </div>

              <div className="space-y-1">
                <div className="relative">
                  <input
                    type={showNewConfirmPassword ? "text" : "password"}
                    value={forgotPasswordConfirmPassword}
                    onChange={(e) => { setForgotPasswordConfirmPassword(e.target.value); setError(null); }}
                    placeholder="Confirm new password"
                    className={`w-full bg-black border ${
                      forgotPasswordConfirmPassword.length === 0
                        ? 'border-zinc-800'
                        : forgotPasswordConfirmPassword !== forgotPasswordNewPassword
                        ? 'border-red-500'
                        : 'border-green-500'
                    } rounded-xl px-4 py-4 pr-12 text-white placeholder-zinc-500 focus:outline-none transition-colors`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewConfirmPassword(!showNewConfirmPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                  >
                    {showNewConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {forgotPasswordConfirmPassword.length > 0 && forgotPasswordConfirmPassword !== forgotPasswordNewPassword && (
                  <p className="text-red-400 text-[11px] pl-1">Passwords do not match</p>
                )}
              </div>

              {error && <p className="text-red-500 text-sm">{error}</p>}

              <button
                type="submit"
                disabled={
                  loading ||
                  !checkStrongPassword(forgotPasswordNewPassword).valid ||
                  forgotPasswordNewPassword !== forgotPasswordConfirmPassword
                }
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Updating Password...' : 'Save New Password / पासवर्ड अपडेट करें'}
              </button>
            </form>
          </motion.div>
        )}

      </AnimatePresence>

      {/* Email already registered Modal Popup */}
      {showEmailRegisteredPopup && (
        <div className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-[#18181b] border border-zinc-800 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="w-12 h-12 bg-purple-900/30 border border-purple-500/50 rounded-full flex items-center justify-center mx-auto text-purple-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">ईमेल पहले से मौजूद है!</h3>
              <h4 className="text-xs text-zinc-400">Email Already Registered</h4>
            </div>
            <p className="text-zinc-300 text-xs leading-relaxed">
              यह ईमेल आईडी (<span className="text-white font-semibold">{signupEmail}</span>) पहले से ही रजिस्टर्ड है। कृपया दूसरा ईमेल इस्तेमाल करें या अपने इसी अकाउंट से लॉगिन करें।
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={() => {
                  setShowEmailRegisteredPopup(false);
                  setMode('login');
                  setLoginIdentifier(signupEmail);
                }}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3 rounded-full text-xs transition-colors"
              >
                अभी लॉगिन करें (Log In Now)
              </button>
              <button
                onClick={() => setShowEmailRegisteredPopup(false)}
                className="w-full bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border border-zinc-800 py-3 rounded-full text-xs transition-colors"
              >
                दूसरा ईमेल डालें (Change Email)
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* WEB DOWNLOAD APP BANNER POP-UP */}
      <AnimatePresence>
        {showDownloadBanner && (
          <motion.div
            initial={{ opacity: 0, y: 150 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 150 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="absolute bottom-0 left-0 right-0 md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:max-w-md bg-white border-t md:border border-zinc-200/80 shadow-[0_-10px_40px_rgba(0,0,0,0.12)] md:rounded-3xl p-5 z-[50] select-none text-zinc-900"
          >
            {/* Close Button X (top right) */}
            <button
              onClick={() => {
                setShowDownloadBanner(false);
              }}
              className="absolute top-4 right-4 p-2 hover:bg-zinc-100/80 rounded-full text-zinc-400 hover:text-zinc-700 transition-all cursor-pointer border border-transparent"
              title="Dismiss"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Content Area */}
            <div className="flex items-start gap-4 pr-8">
              {/* App Icon (Squircle shape, premium style) */}
              <div className="w-14 h-14 bg-purple-50 border border-purple-100 flex items-center justify-center rounded-2xl shrink-0 shadow-sm">
                <SumoraLogo className="w-9 h-9 text-purple-600" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-zinc-900 tracking-tight">
                  Sumora Android App
                </h4>
                <p className="text-xs text-zinc-500 font-semibold leading-relaxed">
                  Better experience ke liye Sumora App download karein
                </p>
              </div>
            </div>

            {/* Download Button (placed below) */}
            <div className="mt-5">
              <a
                href="/Sumora-v1.1.0-release.apk"
                download="Sumora-v1.1.0-release.apk"
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-purple-600 hover:bg-purple-700 active:scale-[0.98] text-white text-sm font-bold rounded-2xl shadow-[0_4px_18px_rgba(124,58,237,0.3)] transition-all cursor-pointer text-center"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                Download App
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
