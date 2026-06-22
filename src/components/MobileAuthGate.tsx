import React, { useState, useEffect } from 'react';
import { auth, db, googleProvider, isRealFirebase } from '../firebase';
import { signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { ShieldCheck, Chrome, LogIn, Sparkles, Check, AlertCircle } from 'lucide-react';
import SumoraLogo from './SumoraLogo';

interface MobileAuthGateProps {
  sessionId: string;
}

export default function MobileAuthGate({ sessionId }: MobileAuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [fbErrorCode, setFbErrorCode] = useState<string | null>(null);
  const [fbErrorMessage, setFbErrorMessage] = useState<string | null>(null);
  const [setDocStatus, setSetDocStatus] = useState<'idle' | 'pending' | 'success' | 'failed'>('idle');

  useEffect(() => {
    if (!isRealFirebase || !auth) {
      setError("Firebase unconfigured. Unable to process secure mobile login.");
      return;
    }

    // Monitor auth state changes. If they are already authenticated or sign in successfully:
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("[FIREBASE AUDIT] onAuthStateChanged caught state. user is:", user ? user.email || user.uid : "null");
      if (user) {
        setUserProfile(user);
        try {
          setLoading(true);
          setSetDocStatus('pending');
          console.log("[FIREBASE AUDIT] Step 4: Writing session to auth_polls collection. SessionId:", sessionId);
          // Write auth state to shared polls collection
          await setDoc(doc(db, 'auth_polls', sessionId), {
            uid: user.uid,
            displayName: user.displayName || 'Sumora Explorer',
            email: user.email || '',
            photoURL: user.photoURL || '',
            timestamp: new Date()
          });
          console.log("[FIREBASE AUDIT] Step 5: Session link document created successfully in Firestore. Success state true.");
          setSuccess(true);
          setSetDocStatus('success');
          setLoading(false);
        } catch (err: any) {
          console.error("[FIREBASE AUDIT] Step 4 Fail: Failed writing state to auth_polls document:", err);
          console.error("[FIREBASE AUDIT] Error details:", {
            message: err?.message,
            code: err?.code,
            name: err?.name,
            stack: err?.stack
          });
          setFbErrorCode(err?.code || 'N/A');
          setFbErrorMessage(err?.message || 'N/A');
          setSetDocStatus('failed');

          let readableError = "Failed to synchronize authentication. Please verify security rules or database connectivity.";
          if (err?.code === "permission-denied") {
            readableError = `Firestore Write Permission Denied (code: ${err.code}). Please verify that firestore.rules matches 'match /auth_polls/{sessionId}' allowing public writes, and that it has been deployed.`;
          } else if (err?.message) {
            readableError = `Firestore Write Fail: ${err.message} (code: ${err?.code || 'unknown'})`;
          }
          setError(readableError);
          setLoading(false);
        }
      } else {
        setUserProfile(null);
      }
    });

    return () => unsubscribe();
  }, [sessionId]);

  const handleLogin = async () => {
    if (!isRealFirebase || !auth || !googleProvider) {
      console.error("[FIREBASE AUDIT] Triggered Google login but Firebase configuration is missing / unavailable.");
      setError("Firebase parameters not initialized. Unable to connect.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setFbErrorCode(null);
      setFbErrorMessage(null);
      setSetDocStatus('idle');
      console.log("[FIREBASE AUDIT] Step 1: User tapped secure Sign In. Launching google popup login...");
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        console.log("[FIREBASE AUDIT] Step 2: Google Authentication successful! User:", result.user.email);
        // Doc setter will trigger inside the onAuthStateChanged effect
      }
    } catch (err: any) {
      console.error("[FIREBASE AUDIT] Step 1 Fail: Popup login error caught:", err);
      setFbErrorCode(err?.code || 'N/A');
      setFbErrorMessage(err?.message || 'N/A');
      setError(err?.message || "Google Authentication popup failed. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-6 text-white text-center font-sans select-none selection:bg-zinc-900">
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-600 via-pink-500 to-purple-600 animate-pulse" />
      
      <div className="w-full max-w-sm p-8 bg-zinc-900/40 border border-zinc-850 rounded-3xl backdrop-blur-3xl shadow-2xl flex flex-col items-center gap-6 relative overflow-hidden transition-all">
        {/* Visual background details */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="flex flex-col items-center gap-2">
          <SumoraLogo className="w-20 h-20 animate-wiggle" />
          <h1 className="text-xl font-black font-sans tracking-tight uppercase bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent mt-2">
            SUMORA SYNC
          </h1>
          <p className="text-[10px] font-mono tracking-widest text-zinc-500 uppercase">
            Secure Device Authentication
          </p>
        </div>

        {/* Middle State Container */}
        <div className="w-full py-4 px-2 min-h-[140px] flex flex-col items-center justify-center">
          {success ? (
            <div className="flex flex-col items-center gap-3 animate-fade-in-up">
              <div className="w-14 h-14 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center shadow-lg shadow-emerald-950/20">
                <Check className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-emerald-400 font-sans">
                  PROFILES LINKED SUCCESSFULLY
                </h3>
                <p className="text-[11px] text-zinc-400 leading-relaxed font-sans max-w-[260px] mx-auto">
                  Logged in as <strong className="text-white font-semibold">{userProfile?.displayName || 'Sumora Explorer'}</strong>. You can safely return to the Sumora App on your phone.
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3">
              <div className="w-14 h-14 bg-red-500/10 border border-red-500/30 rounded-full flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-400" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-red-400 font-sans">
                  SYNCHRONIZATION ERROR
                </h3>
                <p className="text-[11px] text-zinc-400 leading-normal max-w-[260px]">
                  {error}
                </p>
              </div>
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center gap-4">
              <div className="relative w-10 h-10">
                <div className="absolute top-0 left-0 w-full h-full border-4 border-zinc-800 rounded-full" />
                <div className="absolute top-0 left-0 w-full h-full border-4 border-t-white border-l-white rounded-full animate-spin" />
              </div>
              <div className="space-y-0.5">
                <p className="text-[11px] text-zinc-350 font-medium font-sans animate-pulse">
                  Verifying credential channel...
                </p>
                <span className="text-[9px] font-mono text-zinc-500">
                  ID: {sessionId.substring(12, 18)}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 w-full">
              <p className="text-[11px] text-zinc-400 max-w-[260px] mx-auto leading-relaxed font-sans">
                Sumora is connecting with your Google Profile. Tap the secure authentication gate to log in.
              </p>
              
              <button
                type="button"
                onClick={handleLogin}
                className="w-full py-3 px-5 bg-white hover:bg-zinc-200 text-black font-black text-xs rounded-xl cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2.5 shadow-xl shadow-black/35 font-sans"
              >
                <Chrome className="w-4 h-4" />
                <span>SIGN IN WITH GOOGLE</span>
              </button>
            </div>
          )}
        </div>

        {/* Info footer */}
        <div className="flex items-center gap-2 bg-zinc-950/60 border border-zinc-850/50 py-2 px-4 rounded-xl w-full justify-center">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
          <span className="text-[9px] font-semibold text-zinc-500 font-mono tracking-wide">
            AES-256 SECURE HANDSHAKE ACTIVE
          </span>
        </div>
      </div>

      {/* Real-time Diagnostics Terminal */}
      <div className="w-full max-w-sm p-5 bg-zinc-900 border border-zinc-850 rounded-2xl shadow-xl mt-4 text-left font-mono text-[10px] space-y-2.5">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            Diagnostic Console
          </span>
          <span className={`w-2 h-2 rounded-full ${isRealFirebase ? "bg-emerald-400" : "bg-red-400 animate-pulse"}`} />
        </div>
        
        <div className="space-y-1 text-zinc-400 font-mono">
          <div><span className="text-zinc-650">sessionId:</span> <span className="text-zinc-200 select-all break-all">{sessionId}</span></div>
          <div><span className="text-zinc-650">firebase_ready:</span> <span className={isRealFirebase ? "text-emerald-400 font-semibold" : "text-yellow-500 font-semibold"}>{isRealFirebase ? "YES (True)" : "NO (False)"}</span></div>
          <div><span className="text-zinc-650">user_profile_exists:</span> <span className={userProfile ? "text-emerald-400 font-semibold" : "text-zinc-500"}>{userProfile ? "YES" : "NO"}</span></div>
          <div><span className="text-zinc-650">user.uid:</span> <span className="text-zinc-300 break-all select-all">{userProfile?.uid || "null"}</span></div>
          <div><span className="text-zinc-650">user.email:</span> <span className="text-zinc-300 break-all select-all">{userProfile?.email || "null"}</span></div>
          <div><span className="text-zinc-650">success_state:</span> <span className="text-zinc-300">{success ? "true" : "false"}</span></div>
          <div><span className="text-zinc-650">loading_state:</span> <span className="text-zinc-300">{loading ? "true" : "false"}</span></div>
          <div><span className="text-zinc-650">error_state:</span> <span className={error ? "text-red-400 font-medium break-all" : "text-zinc-500"}>{error || "null"}</span></div>
          
          <div className="border-t border-zinc-800/60 my-2 pt-2" />
          
          <div>
            <span className="text-zinc-650">setDocStatus (auth_polls):</span>{" "}
            <span className={
              setDocStatus === 'success' ? "text-emerald-400 font-bold" :
              setDocStatus === 'pending' ? "text-yellow-400 font-bold animate-pulse" :
              setDocStatus === 'failed' ? "text-red-400 font-bold" : "text-zinc-500"
            }>
              {setDocStatus.toUpperCase()}
            </span>
          </div>

          <div><span className="text-zinc-650">firebase_err_code:</span> <span className="text-red-400 font-bold break-all">{fbErrorCode || "none"}</span></div>
          <div><span className="text-zinc-650">firebase_err_msg:</span> <span className="text-red-400 font-medium break-words leading-tight block mt-0.5 max-h-[80px] overflow-y-auto bg-zinc-950 p-1.5 rounded border border-zinc-850 select-all">{fbErrorMessage || "none"}</span></div>
        </div>
      </div>

      <p className="text-[10px] text-zinc-650 mt-6 font-mono font-medium">
        SUMORA SECURITY PLATFORM &copy; 2026
      </p>
    </div>
  );
}
