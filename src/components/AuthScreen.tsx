import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2, Download, X } from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword, signInWithCustomToken } from 'firebase/auth';
import SumoraLogo from './SumoraLogo';
import { getApiUrl } from '../utils/api';
import { Capacitor } from '@capacitor/core';

interface AuthScreenProps {
  onLoginSuccess: (data?: any) => void;
}

type AuthMode = 'login' | 'signup' | 'signup_otp' | 'forgot_password_request' | 'forgot_password_verify' | 'forgot_password_reset';

export default function AuthScreen({ onLoginSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signup');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login State
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup State
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupOtp, setSignupOtp] = useState('');
  const [forgotPasswordIdentifier, setForgotPasswordIdentifier] = useState('');
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState('');
  const [forgotPasswordHint, setForgotPasswordHint] = useState('');

  // Password reset state
  const [forgotPasswordNewPassword, setForgotPasswordNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Username validation state
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');

  // Email validation state
  const [emailStatus, setEmailStatus] = useState<'idle' | 'checking' | 'registered' | 'available' | 'invalid'>('idle');
  const [showEmailRegisteredPopup, setShowEmailRegisteredPopup] = useState(false);
  const [showTopAlert, setShowTopAlert] = useState(false);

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

  // Debounced username check
  useEffect(() => {
    if (mode !== 'signup') return;
    
    if (signupUsername.length < 3) {
      setUsernameStatus('idle');
      return;
    }

    console.log(`[Frontend] Username changed, debouncing for check: ${signupUsername}`);
    setUsernameStatus('checking');

    const timer = setTimeout(async () => {
      console.log(`[Frontend] Debounce finished, starting check for: ${signupUsername}`);
      try {
        const url = `${getApiUrl().replace(/\/$/, '')}/api/auth/check-username`;
        console.log(`[Frontend] Calling API: ${url}`);
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: signupUsername })
        });
        
        console.log(`[Frontend] Response status: ${response.status}`);
        
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("text/html")) {
          setUsernameStatus('idle');
          setError("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
          return;
        }

        const data = await response.json();
        console.log(`[Frontend] Response data:`, data);
        
        if (data.available) {
          setUsernameStatus('available');
        } else {
          setUsernameStatus('taken');
        }
      } catch (e: any) {
        setUsernameStatus('idle');
        setError(`API Error: ${e.message || String(e)}`);
      }
    }, 300);

    return () => clearTimeout(timer);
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
    if (!loginIdentifier || !loginPassword) {
      setError("Please enter all fields.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      console.log(`[handleLogin] Requesting URL: ${getApiUrl().replace(/\/$/, '')}/api/auth/login`);
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword
        })
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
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
      // Detailed error for "Failed to fetch"
      if (err.message === "Failed to fetch") {
         setError(`Network Error (Failed to fetch). URL: ${getApiUrl().replace(/\/$/, '')}/api/auth/login. Check console for details.`);
      } else {
         setError(err.message || "Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    if (!signupEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signupEmail, isSignup: true, password: signupPassword })
      });
      
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
      }

      const data = await response.json();
      if (!response.ok) {
        if (data.error === "ALREADY_REGISTERED" || (response.status === 400 && (data.error?.includes("already registered") || data.message?.includes("already have an account") || data.error?.includes("already have an account")))) {
          setShowTopAlert(true);
          setError("An account with this email already exists. You can sign in using the 'Sign in' page.");
          return;
        }
        let errMessage = data.error || 'Failed to request OTP';
        if (data.details) errMessage += ` | Details: ${data.details}`;
        if (data.stack) errMessage += ` | Stack: ${data.stack}`;
        throw new Error(errMessage);
      }
      
      if (data.customToken) {
        const { signInWithCustomToken } = await import('firebase/auth');
        const { auth } = await import('../firebase');
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess(data);
        return;
      }
      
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
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: signupEmail,
          otp: signupOtp,
          isSignup: true,
          username: signupUsername,
          password: signupPassword
        })
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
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

  const handleForgotPasswordRequest = async () => {
    if (!forgotPasswordIdentifier) {
      setError("Please enter your email or username.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/forgot-password/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotPasswordIdentifier })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to request reset code');
      }
      
      setForgotPasswordHint(data.emailHint || '');
      setMode('forgot_password_verify');
    } catch (err: any) {
      setError(err.message);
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
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/forgot-password/verify-otp-only`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotPasswordIdentifier,
          otp: forgotPasswordOtp
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to verify code');
      }

      setMode('forgot_password_reset');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordReset = async () => {
    if (!forgotPasswordNewPassword || forgotPasswordNewPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/forgot-password/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotPasswordIdentifier,
          otp: forgotPasswordOtp,
          newPassword: forgotPasswordNewPassword
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to reset password');
      }

      // Automatically sign in the user if token is returned
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess(data);
      } else {
        alert("पासवर्ड सफलतापूर्वक बदल गया है! (Password reset successfully!)");
        setMode('login');
        setLoginIdentifier(forgotPasswordIdentifier);
        setLoginPassword('');
      }

      setForgotPasswordIdentifier('');
      setForgotPasswordOtp('');
      setForgotPasswordNewPassword('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const [showPassword, setShowPassword] = useState(false);

  // Render helpers
  const renderHeader = (title: string, onBack: () => void) => (
    <div className="flex items-center p-4 border-b border-zinc-800">
      <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-zinc-800 transition-colors">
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
            className="flex-1 flex flex-col px-6 pb-6 relative h-full justify-between"
          >
            <div className="w-full flex items-center pt-4 shrink-0">
              <button 
                onClick={() => { setError(null); setMode('signup'); }}
                className="p-2 -ml-2 rounded-full hover:bg-zinc-900 transition-colors"
                title="Go to signup"
              >
                <ArrowLeft className="w-6 h-6 text-white" />
              </button>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center">
              <SumoraLogo className="w-20 h-20 mb-8 text-white" />
              
              <div className="w-full space-y-4">
                <input
                  type="text"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Username or email"
                  className="w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
                />
                
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
                />

                {error && <p className="text-red-500 text-sm">{error}</p>}

                <button
                  onClick={handleLogin}
                  disabled={loading || !loginIdentifier || !loginPassword}
                  className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-2"
                >
                  {loading ? 'Logging in...' : 'Log in'}
                </button>

                <div className="flex justify-center mt-4">
                  <button 
                    onClick={() => { setError(null); setMode('forgot_password_request'); }}
                    className="text-zinc-300 text-sm font-semibold hover:text-white"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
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
            <div className="flex-1 flex flex-col items-center justify-center pt-6">
              <SumoraLogo className="w-20 h-20 mb-8 text-white" />
              
              <div className="w-full space-y-4">
                {/* Username Input */}
                <div className="relative">
                  <input
                    type="text"
                    value={signupUsername}
                    onChange={(e) => {
                      const val = e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '');
                      setSignupUsername(val);
                      setError(null);
                    }}
                    placeholder="Username"
                    className={`w-full bg-[#121212] border ${
                      signupUsername.length === 0 
                        ? 'border-zinc-800' 
                        : signupUsername.length < 3 
                        ? 'border-zinc-800' 
                        : usernameStatus === 'taken' 
                        ? 'border-red-500' 
                        : usernameStatus === 'available' 
                        ? 'border-green-500' 
                        : 'border-zinc-800'
                    } rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors`}
                    maxLength={20}
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center">
                    {usernameStatus === 'checking' && <div className="w-4 h-4 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />}
                    {signupUsername.length >= 3 && usernameStatus === 'available' && <CheckCircle2 className="w-5 h-5 text-green-500" />}
                    {signupUsername.length >= 3 && usernameStatus === 'taken' && <AlertCircle className="w-5 h-5 text-red-500" />}
                  </div>
                </div>

                {/* Password Input */}
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={signupPassword}
                    onChange={(e) => { setSignupPassword(e.target.value); setError(null); }}
                    placeholder="Password"
                    className={`w-full bg-[#121212] border ${
                      signupPassword.length === 0 
                        ? 'border-zinc-800' 
                        : signupPassword.length < 6 
                        ? 'border-red-500' 
                        : 'border-green-500'
                    } rounded-xl px-4 py-3.5 pr-12 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors`}
                  />
                  <button 
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* Email Input */}
                <div className="relative">
                  <input
                    type="email"
                    value={signupEmail}
                    onChange={(e) => { setSignupEmail(e.target.value); setError(null); }}
                    placeholder="Email address"
                    className="w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
                  />
                </div>

                {/* Status messages */}
                {signupUsername.length > 0 && signupUsername.length < 3 && (
                  <p className="text-zinc-500 text-[11px] text-center">Username must be at least 3 characters</p>
                )}
                {signupPassword.length > 0 && signupPassword.length < 6 && (
                  <p className="text-red-400 text-[11px] text-center">Password must be at least 6 characters</p>
                )}
                {signupEmail.length > 0 && emailStatus === 'registered' && (
                  <p className="text-red-400 text-[11px] font-semibold text-center animate-pulse">
                    This email is already registered! Please log in instead.
                  </p>
                )}

                {error && <p className="text-red-500 text-sm text-center">{error}</p>}

                {/* Next Button */}
                <button
                  onClick={handleRequestOtp}
                  disabled={
                    loading || 
                    signupUsername.length < 3 || 
                    usernameStatus !== 'available' || 
                    signupPassword.length < 6 || 
                    emailStatus !== 'available'
                  }
                  className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-40 mt-2 flex items-center justify-center gap-2"
                >
                  {loading ? 'Sending Code...' : 'Create account'}
                </button>
              </div>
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
            {renderHeader('Enter code', () => { setError(null); setMode('signup'); })}
            
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Enter the confirmation code</h2>
              <p className="text-zinc-400 text-sm mb-6">
                To confirm your account, enter the 6-digit code we sent to <span className="font-bold text-white">{signupEmail}</span>.
              </p>

              <input
                type="text"
                value={signupOtp}
                onChange={(e) => { setSignupOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                placeholder="Confirmation code"
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-xl tracking-[0.2em] font-mono placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
              />

              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}

              <button
                onClick={handleVerifyOtp}
                disabled={loading || signupOtp.length !== 6}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Creating Account...' : 'Next'}
              </button>
              
              <div className="flex justify-center mt-4">
                <button onClick={handleRequestOtp} disabled={loading} className="text-[#9333ea] text-sm font-semibold hover:text-purple-400">
                  I didn't get the code
                </button>
              </div>
            </div>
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
            {renderHeader('Account recovery', () => { setError(null); setMode('login'); })}
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Find your account</h2>
              <p className="text-zinc-400 text-sm mb-6">Enter your username or email address.</p>
              <input
                type="text"
                value={forgotPasswordIdentifier}
                onChange={(e) => { setForgotPasswordIdentifier(e.target.value); setError(null); }}
                placeholder="Username or email"
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-lg placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                autoFocus
              />
              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}
              <button
                onClick={handleForgotPasswordRequest}
                disabled={loading || !forgotPasswordIdentifier}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Sending code...' : 'Next'}
              </button>
            </div>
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
            {renderHeader('Enter code', () => { setError(null); setMode('forgot_password_request'); })}
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Check your email</h2>
              <p className="text-zinc-400 text-sm mb-6">
                Enter the 6-digit code we sent to your email <span className="font-bold text-white">{forgotPasswordHint}</span>.
              </p>
              <input
                type="text"
                value={forgotPasswordOtp}
                onChange={(e) => { setForgotPasswordOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                placeholder="Confirmation code"
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-xl tracking-[0.2em] font-mono placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                autoFocus
              />
              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}
              <button
                onClick={handleForgotPasswordVerify}
                disabled={loading || forgotPasswordOtp.length !== 6}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Verifying...' : 'Next'}
              </button>
            </div>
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
            {renderHeader('Reset Password', () => { setError(null); setMode('forgot_password_verify'); })}
            <div className="flex-1 px-6 pt-4 space-y-6">
              <div>
                <h2 className="text-2xl font-bold mb-2">Create new password</h2>
                <p className="text-zinc-400 text-sm">
                  Your OTP has been verified. Enter your brand new password below.
                </p>
              </div>

              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  value={forgotPasswordNewPassword}
                  onChange={(e) => { setForgotPasswordNewPassword(e.target.value); setError(null); }}
                  placeholder="New password (min 6 characters)"
                  className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 pr-12 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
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

              {error && <p className="text-red-500 text-sm">{error}</p>}

              <button
                onClick={handleForgotPasswordReset}
                disabled={loading || forgotPasswordNewPassword.length < 6}
                className="w-full bg-[#9333ea] hover:bg-purple-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50"
              >
                {loading ? 'Updating Password...' : 'Reset Password'}
              </button>
            </div>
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
