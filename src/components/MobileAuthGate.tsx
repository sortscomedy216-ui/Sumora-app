import React, { useState, useEffect } from 'react';
import { auth, db, googleProvider, isRealFirebase } from '../firebase';
import { signInWithPopup, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import SumoraLogo from './SumoraLogo';

interface MobileAuthGateProps {
  sessionId: string;
}

// Flawless, precise SVG paths for Google's official multicolored "G" icon
const GoogleIcon = () => (
  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" version="1.1" xmlns="http://www.w3.org/2000/svg">
    <path fill="#EA4335" d="M12.219,5.093c1.602,0,2.946,0.551,4.019,1.484l2.964-2.964C17.404,1.905,15.006,1,12.219,1C7.886,1,4.148,3.476,2.339,7.093l3.665,2.839C6.87,7.34,9.319,5.093,12.219,5.093z" />
    <path fill="#4285F4" d="M22.56,12.251c0-0.781-0.071-1.531-0.201-2.25H12V14.26h5.92c-0.255,1.367-1.025,2.525-2.186,3.305l3.414,2.645C21.144,18.4,22.56,15.542,22.56,12.251z" />
    <path fill="#FBBC05" d="M5.875,14.093c-0.22-0.661-0.345-1.364-0.345-2.093c0-0.729,0.125-1.432,0.345-2.093l-3.665-2.839C1.41,8.553,1,10.224,1,12c0,1.776,0.41,3.447,1.209,4.907L5.875,14.093z" />
    <path fill="#34A853" d="M12.219,19.093c-2.9,0-5.349-2.247-6.224-5l-3.791,2.937C4.012,20.643,7.785,23,12.219,23c2.973,0,5.462-0.985,7.283-2.66l-3.414-2.645C15.02,18.428,13.738,19.093,12.219,19.093z" />
  </svg>
);

export default function MobileAuthGate({ sessionId }: MobileAuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  // Auto-close dynamically as soon as success registration is achieved
  useEffect(() => {
    if (success) {
      const autoClose = async () => {
        try {
          const { Browser } = await import('@capacitor/browser');
          await Browser.close();
        } catch (e) {
          console.warn("[MobileAuthGate] Auto browser close not available:", e);
        }
        window.close();
      };
      
      // Delay slightly so the change registers, then close
      const timeout = setTimeout(autoClose, 1200);
      return () => clearTimeout(timeout);
    }
  }, [success]);

  useEffect(() => {
    if (isRealFirebase && auth) {
      console.log("[FIREBASE AUDIT] MobileAuthGate mounted - pre-clearing any stale secure browser sessions.");
      signOut(auth).catch((err) => {
        console.warn("[FIREBASE AUDIT] Pre-clear session warning:", err);
      });
    }
  }, []);

  useEffect(() => {
    if (!isRealFirebase || !auth) {
      setError("Firebase unconfigured.");
      return;
    }

    // Monitor auth state changes. If they are already authenticated or sign in successfully:
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("[FIREBASE AUDIT] onAuthStateChanged caught state. user is:", user ? user.email || user.uid : "null");
      if (user) {
        setUserProfile(user);
        try {
          setLoading(true);

          // Check if this user is in the admins collection in Firestore (runs securely browser-side)
          let isAdminValue = false;
          try {
            const adminDocRef = doc(db, 'admins', user.uid);
            const adminDocSnap = await getDoc(adminDocRef);
            if (adminDocSnap.exists() && adminDocSnap.data()?.role === 'admin') {
              isAdminValue = true;
              console.log("[FIREBASE AUDIT] Admin access confirmed in browser-side check for:", user.uid);
            }
          } catch (adminErr: any) {
            console.warn("[FIREBASE AUDIT] Pre-check admin verify bypassed on secure page:", adminErr?.message);
          }

          console.log("[FIREBASE AUDIT] Step 4: Writing session to auth_polls collection. SessionId:", sessionId, "isAdmin:", isAdminValue);
          // Write auth state to shared polls collection
          await setDoc(doc(db, 'auth_polls', sessionId), {
            uid: user.uid,
            displayName: user.displayName || 'Sumora Explorer',
            email: user.email || '',
            photoURL: user.photoURL || '',
            isAdmin: isAdminValue,
            timestamp: new Date()
          });
          console.log("[FIREBASE AUDIT] Step 5: Session link document created successfully in Firestore. Success state true.");
          
          // Save local user session so the user is also logged in locally on this web browser device!
          try {
            const localUser = {
              uid: user.uid,
              displayName: user.displayName || 'Sumora Explorer',
              email: user.email || '',
              photoURL: user.photoURL || '',
              isAdmin: isAdminValue
            };
            localStorage.setItem('sumora_user', JSON.stringify(localUser));
          } catch (storageErr) {
            console.warn("[MobileAuthGate] Failed to persist local user session:", storageErr);
          }

          setSuccess(true);
          setLoading(false);
        } catch (err: any) {
          console.error("[FIREBASE AUDIT] Step 4 Fail: Failed writing state to auth_polls document:", err);
          setError(err?.message || "Failed to synchronize authentication.");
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
      setError("Firebase parameters not initialized. Unable to connect.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Force sign-out before triggering next sign-in to prevent auto-reusing credentials
      try {
        await signOut(auth);
      } catch (soErr) {
        console.warn("[FIREBASE AUDIT] Pre-login signout warning:", soErr);
      }

      // Configure Google Auth provider to always force Google Account selection
      googleProvider.setCustomParameters({
        prompt: 'select_account'
      });

      console.log("[FIREBASE AUDIT] Launching Google popup login with forced select_account prompt...");
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.error("[FIREBASE AUDIT] Popup login error caught:", err);
      setLoading(false);
      
      const errCode = err?.code || '';
      const errMsg = err?.message || '';
      
      // If the user canceled or closed the popup, fail quietly without blocking UI with warnings
      if (
        errCode === 'auth/popup-closed-by-user' || 
        errCode === 'auth/cancelled-popup-request' ||
        errMsg.includes('popup-closed-by-user') ||
        errMsg.includes('cancelled-popup-request')
      ) {
        setError(null);
      } else {
        setError("Google Authentication failed. Please verify connection and retry.");
        setTimeout(() => setError(null), 4000);
      }
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-white text-center font-sans select-none selection:bg-zinc-900">
      
      {success ? (
        // When success happens: show App Logo and underneath white button "BACK TO APP" or "CONTINUE TO WEB APP"
        <div className="flex flex-col items-center gap-4 animate-fade-in w-full max-w-xs">
          <SumoraLogo className="w-28 h-28 transform hover:scale-105 duration-300 animate-pulse" />
          <p className="text-zinc-400 text-xs font-sans mt-2 mb-4 leading-relaxed">
            Authentication successful! You can now close this browser or continue using the web app.
          </p>

          <button
            type="button"
            onClick={async () => {
              try {
                const { Browser } = await import('@capacitor/browser');
                await Browser.close();
              } catch (e) {
                console.warn("[MobileAuthGate] Browser trigger close failed:", e);
              }
              window.close();
            }}
            className="w-full py-3.5 px-6 bg-white hover:bg-zinc-100 text-black font-black text-xs tracking-wider uppercase rounded-2xl cursor-pointer transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-xl shadow-black/10 font-sans"
          >
            <span>BACK TO APP (MOBILE)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              // Reset the URL params to load standard workspace with this user
              window.location.href = window.location.origin + window.location.pathname;
            }}
            className="w-full py-3.5 px-6 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 font-bold text-xs tracking-wider uppercase rounded-2xl cursor-pointer transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-xl font-sans"
          >
            <span>CONTINUE TO WEB APP</span>
          </button>
        </div>
      ) : loading ? (
        // Clean loader during setup
        <div className="flex flex-col items-center gap-6 animate-fade-in">
          <div className="relative">
            <SumoraLogo className="w-28 h-28 animate-pulse" />
            <div className="absolute inset-0 rounded-full border-4 border-t-white border-zinc-900 animate-spin pointer-events-none" />
          </div>
          <span className="text-zinc-500 text-xs tracking-widest font-sans uppercase">
            Loading...
          </span>
        </div>
      ) : (
        // The master clean fit screen: JUST Logo, text name "Sumora", button with original Google Logo, and NO decorations / borders / details / red errors.
        <div className="flex flex-col items-center gap-8 animate-fade-in w-full max-w-xs">
          <div className="flex flex-col items-center gap-4">
            <SumoraLogo className="w-28 h-28 transform hover:scale-105 duration-300" />
            <h1 className="text-3xl font-black tracking-tight text-white font-sans mt-2">
              Sumora
            </h1>
          </div>

          <button
            type="button"
            onClick={handleLogin}
            className="w-full py-3.5 px-6 bg-white hover:bg-zinc-100 text-black font-black text-xs tracking-wider uppercase rounded-2xl cursor-pointer transition-all active:scale-[0.98] flex items-center justify-center gap-3 shadow-xl shadow-black/10 font-sans"
          >
            <GoogleIcon />
            <span>Login with Google</span>
          </button>
        </div>
      )}
    </div>
  );
}
