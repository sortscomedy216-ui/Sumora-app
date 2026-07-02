import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword, signInWithCustomToken } from 'firebase/auth';
import SumoraLogo from './SumoraLogo';

interface AuthScreenProps {
  onLoginSuccess: () => void;
}

type AuthMode = 'login' | 'signup_username' | 'signup_password' | 'signup_email' | 'signup_otp' | 'forgot_password_request' | 'forgot_password_verify' | 'choose_account';

export default function AuthScreen({ onLoginSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Available accounts when multiple exist for an email
  const [availableAccounts, setAvailableAccounts] = useState<{username: string, displayName: string, photoURL: string}[]>([]);
  const [pendingAction, setPendingAction] = useState<'login' | 'forgot_password'>('login');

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

  // Username validation state
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');

  // Utility to resolve API URL
  const getApiUrl = () => {
    return "https://api.sumora.vedoworld.in";
  };

  // Debounced username check
  useEffect(() => {
    if (mode !== 'signup_username') return;
    
    if (signupUsername.length < 3) {
      setUsernameStatus('idle');
      return;
    }

    console.log(`[Frontend] Username changed, debouncing for check: ${signupUsername}`);

    const timer = setTimeout(async () => {
      console.log(`[Frontend] Debounce finished, starting check for: ${signupUsername}`);
      setUsernameStatus('checking');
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

  const handleLogin = async () => {
    if (!loginIdentifier || !loginPassword) {
      setError("Please enter all fields.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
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

      if (data.multipleAccounts) {
        setAvailableAccounts(data.accounts);
        setPendingAction('login');
        setMode('choose_account');
        return;
      }

      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err: any) {
      setError(err.message || "Login failed");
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
        body: JSON.stringify({ email: signupEmail })
      });
      
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
      }

      const data = await response.json();
      if (!response.ok) {
        let errMessage = data.error || 'Failed to request OTP';
        if (data.details) errMessage += ` | Details: ${data.details}`;
        if (data.stack) errMessage += ` | Stack: ${data.stack}`;
        throw new Error(errMessage);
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
        onLoginSuccess();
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

      if (data.multipleAccounts) {
        setAvailableAccounts(data.accounts);
        setPendingAction('forgot_password');
        setMode('choose_account');
        return;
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
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/forgot-password/verify`, {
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

      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAccount = (username: string) => {
    if (pendingAction === 'login') {
      setLoginIdentifier(username);
      // Wait for state to update, then call handleLogin
      // Since handleLogin uses state, we can't just call it immediately because setState is async
      // Better to trigger a re-render and a useEffect? Or we can just pass the identifier to handleLogin directly if we refactor it.
      // Easiest is to set mode back to login, prepopulate the username, and the user just clicks "Log In" again.
      setMode('login');
    } else {
      setForgotPasswordIdentifier(username);
      setMode('forgot_password_request');
      // Similar here, they just have to click the button again, or we can auto-submit.
      // Auto-submit is better, let's just do it directly.
    }
  };

  const autoSubmitLogin = async (username: string) => {
    setLoginIdentifier(username);
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username, password: loginPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Login failed');
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err: any) {
      setError(err.message);
      setMode('login');
    } finally {
      setLoading(false);
    }
  };

  const autoSubmitForgotPassword = async (username: string) => {
    setForgotPasswordIdentifier(username);
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/auth/forgot-password/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to request reset code');
      setForgotPasswordHint(data.emailHint || '');
      setMode('forgot_password_verify');
    } catch (err: any) {
      setError(err.message);
      setMode('forgot_password_request');
    } finally {
      setLoading(false);
    }
  };

  const onAccountSelect = (username: string) => {
    if (pendingAction === 'login') autoSubmitLogin(username);
    else autoSubmitForgotPassword(username);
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
      <AnimatePresence mode="wait">
        
        {/* LOGIN SCREEN */}
        {mode === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col px-6 pb-6 relative h-full"
          >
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
                  className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-2"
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
              <button
                onClick={() => { setError(null); setMode('signup_username'); }}
                className="w-full bg-transparent border border-[#dc2626] text-[#dc2626] font-bold py-3.5 rounded-full transition-colors"
              >
                Create new account
              </button>
              <div className="flex items-center gap-1.5 mt-6 text-zinc-500 text-sm font-medium">
                <span className="text-xl leading-none -mt-1">∞</span>
                <span>vedoworld</span>
              </div>
            </div>
          </motion.div>
        )}

        {/* SIGNUP - USERNAME */}
        {mode === 'signup_username' && (
          <motion.div
            key="signup_username"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Create a username', () => { setError(null); setMode('login'); })}
            
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Create a username</h2>
              <p className="text-zinc-400 text-sm mb-6">
                To begin creating an account, add a username. You can change this at any time.
              </p>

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
                  className={`w-full bg-black border ${usernameStatus === 'taken' || error ? 'border-red-500' : usernameStatus === 'available' ? 'border-green-500' : 'border-zinc-800'} rounded-xl px-4 py-4 text-white placeholder-zinc-500 focus:outline-none ${usernameStatus === 'idle' ? 'focus:border-zinc-500' : ''} transition-colors`}
                  maxLength={20}
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  {usernameStatus === 'checking' && <div className="w-5 h-5 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />}
                  {usernameStatus === 'available' && <CheckCircle2 className="w-5 h-5 text-green-500" />}
                  {usernameStatus === 'taken' && <AlertCircle className="w-5 h-5 text-red-500" />}
                </div>
              </div>

              {usernameStatus === 'available' && !error && (
                <p className="text-green-500 text-sm mt-3">
                  Username Available
                </p>
              )}

              {(usernameStatus === 'taken' || error) && (
                <p className="text-red-500 text-sm mt-3">
                  {error || "Username Already Taken"}
                </p>
              )}

              <button
                onClick={() => {
                  if (signupUsername.length < 3) {
                    setError("Username must be at least 3 characters.");
                    return;
                  }
                  if (usernameStatus === 'available') {
                    setError(null);
                    setMode('signup_password');
                  }
                }}
                disabled={usernameStatus !== 'available'}
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                Next
              </button>
            </div>
          </motion.div>
        )}

        {/* SIGNUP - PASSWORD */}
        {mode === 'signup_password' && (
          <motion.div
            key="signup_password"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Create a password', () => { setError(null); setMode('signup_username'); })}
            
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Create a password</h2>
              <p className="text-zinc-400 text-sm mb-6">
                Create a password with at least 6 letters or numbers. It should be something others can't guess.
              </p>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={signupPassword}
                  onChange={(e) => { setSignupPassword(e.target.value); setError(null); }}
                  placeholder="Password"
                  className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 pr-12 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                />
                <button 
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}

              <button
                onClick={() => {
                  if (signupPassword.length < 6) {
                    setError("Password must be at least 6 characters.");
                    return;
                  }
                  setError(null);
                  setMode('signup_email');
                }}
                disabled={signupPassword.length < 6}
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                Next
              </button>
            </div>
          </motion.div>
        )}

        {/* SIGNUP - EMAIL */}
        {mode === 'signup_email' && (
          <motion.div
            key="signup_email"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Add email', () => { setError(null); setMode('signup_password'); })}
            
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">What's your email address?</h2>
              <p className="text-zinc-400 text-sm mb-6">
                Enter the email address where you can be contacted. No one will see this on your profile.
              </p>

              <input
                type="email"
                value={signupEmail}
                onChange={(e) => { setSignupEmail(e.target.value); setError(null); }}
                placeholder="Email address"
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
              />

              {error && <p className="text-red-500 text-sm mt-3">{error}</p>}

              <button
                onClick={handleRequestOtp}
                disabled={loading || !signupEmail}
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Sending Code...' : 'Next'}
              </button>
            </div>
          </motion.div>
        )}

        {/* SIGNUP - OTP */}
        {mode === 'signup_otp' && (
          <motion.div
            key="signup_otp"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Enter code', () => { setError(null); setMode('signup_email'); })}
            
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
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Creating Account...' : 'Next'}
              </button>
              
              <div className="flex justify-center mt-4">
                <button onClick={handleRequestOtp} disabled={loading} className="text-[#dc2626] text-sm font-semibold hover:text-red-400">
                  I didn't get the code
                </button>
              </div>
            </div>
          </motion.div>
        )}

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
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Sending code...' : 'Next'}
              </button>
            </div>
          </motion.div>
        )}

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
                className="w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6"
              >
                {loading ? 'Verifying...' : 'Log in'}
              </button>
            </div>
          </motion.div>
        )}

        {mode === 'choose_account' && (
          <motion.div
            key="choose_account"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col h-full bg-[#121212]"
          >
            {renderHeader('Choose account', () => { setError(null); setMode(pendingAction === 'login' ? 'login' : 'forgot_password_request'); })}
            <div className="flex-1 px-6 pt-4">
              <h2 className="text-2xl font-bold mb-2">Multiple accounts found</h2>
              <p className="text-zinc-400 text-sm mb-6">
                The email address is linked to multiple accounts. Please select the account you want to access.
              </p>
              
              <div className="space-y-3">
                {availableAccounts.map((account) => (
                  <button
                    key={account.username}
                    onClick={() => onAccountSelect(account.username)}
                    disabled={loading}
                    className="w-full flex items-center p-4 bg-black border border-zinc-800 hover:border-zinc-500 rounded-xl transition-colors disabled:opacity-50 text-left"
                  >
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-zinc-800 shrink-0 mr-4">
                      {account.photoURL ? (
                        <img src={account.photoURL} alt={account.username} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xl font-bold text-zinc-500">
                          {account.username.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-white text-lg">{account.displayName || account.username}</div>
                      <div className="text-zinc-500 text-sm">@{account.username}</div>
                    </div>
                  </button>
                ))}
              </div>
              {error && <p className="text-red-500 text-sm mt-4 text-center">{error}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
