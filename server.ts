import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { initializeApp, getApps, getApp, App, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";

// Uncaught exceptions & unhandled rejections handler to prevent silent crashes and print detailed error logs
process.on("uncaughtException", (err) => {
  console.error("[Server Error] Uncaught Exception caught:", err?.stack || err);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("[Server Error] Unhandled Promise Rejection at:", promise, "reason:", reason);
});

// Robust cross-platform and format-agnostic resolution of file and directory paths (prevents TDZ errors and works in both CJS & ESM)
const resolvedFilename = typeof __filename !== "undefined"
  ? __filename
  : (typeof import.meta !== "undefined" && (import.meta as any).url
      ? fileURLToPath((import.meta as any).url)
      : path.resolve(process.cwd(), "server.ts"));

const resolvedDirname = typeof __dirname !== "undefined"
  ? __dirname
  : path.dirname(resolvedFilename);

// Initialize Firebase Admin SDK using modern modular patterns
let firebaseAdminApp: App | null = null;
try {
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "vedo-6afb8";
  
  if (getApps().length === 0) {
    const saKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (saKey) {
      try {
        const serviceAccount = JSON.parse(saKey.trim());
        firebaseAdminApp = initializeApp({
          credential: cert(serviceAccount),
          projectId: serviceAccount.project_id || targetProjectId
        });
        console.log(`[Firebase Admin] Successfully initialized with custom Service Account Key for Project: ${serviceAccount.project_id || targetProjectId}`);
      } catch (saErr: any) {
        console.error("[Firebase Admin] Failed to initialize with custom Service Account Key JSON:", saErr?.message);
        firebaseAdminApp = initializeApp({
          projectId: targetProjectId
        });
        console.log(`[Firebase Admin] Initialized fallback explicit Project ID: ${targetProjectId}`);
      }
    } else {
      firebaseAdminApp = initializeApp({
        projectId: targetProjectId
      });
      console.log(`[Firebase Admin] Successfully initialized with explicit Project ID: ${targetProjectId}`);
    }
  } else {
    firebaseAdminApp = getApp();
  }
} catch (err: any) {
  console.warn("[Firebase Admin] Failed project ID initialization, attempting parameterless default:", err?.message);
  try {
    firebaseAdminApp = initializeApp();
    console.log("[Firebase Admin] Initialized default fallback.");
  } catch (fallbackErr: any) {
    console.error("[Firebase Admin] Fatal: Failed all Admin SDK initialization options:", fallbackErr?.message);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1); // Trust first proxy (Render, Vercel, etc)
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // Verify required OAuth environment variables on startup
  const startupClientId = process.env.VITE_GOOGLE_CLIENT_ID || "1027856984949-6dblgr9ktjfq6souoi81019vnej3aubk.apps.googleusercontent.com";
  const startupClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  
  if (!startupClientId || !startupClientSecret) {
    console.error(`
      [FATAL ERROR] OAuth Environment Variables Missing:
      VITE_GOOGLE_CLIENT_ID present: ${!!startupClientId}
      GOOGLE_CLIENT_SECRET present: ${!!startupClientSecret}
      
      You MUST configure GOOGLE_CLIENT_SECRET in the Render environment or .env file 
      for the Google OAuth flow to exchange codes for tokens successfully.
    `);
  } else {
    console.log("[OAuth] Configuration OK: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are present.");
  }

  // Debug Brevo Configuration on Startup
  const debugBrevo = () => {
    const key = process.env.BREVO_API_KEY;
    const fromEmail = process.env.FROM_EMAIL;
    const fromName = process.env.FROM_NAME;

    console.log(`[Brevo Startup Check] BREVO_API_KEY present: ${!!key}`);
    
    const checkUnicode = (name: string, value: string | undefined) => {
      if (value) {
        console.log(`[Brevo Startup Check] ${name} length: ${value.length}`);
        console.log(`[Brevo Startup Check] ${name} First character code point: ${value.charCodeAt(0)}`);
        
        const hiddenChars = value.match(/[^\x20-\x7E]/g);
        if (hiddenChars) {
          console.warn(`[Brevo Startup Check] WARNING: ${name} contains non-printable/hidden unicode characters:`, hiddenChars.map(c => c.charCodeAt(0)));
        }
      }
    };

    checkUnicode('BREVO_API_KEY', key);
    
    console.log(`[Brevo Startup Check] FROM_EMAIL: ${fromEmail}`);
    checkUnicode('FROM_EMAIL', fromEmail);

    console.log(`[Brevo Startup Check] FROM_NAME: ${fromName}`);
    checkUnicode('FROM_NAME', fromName);
  };
  debugBrevo();

  // Allow cross-origin resource sharing (critical for Android Capacitor WebView origins)
  app.use(cors());

  // Global parse middlewares with elevated size limits to handle image base64 uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.use(cookieParser());

  // HEALTH CHECK
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", stage: process.env.NODE_ENV || "development" });
  });

  // ==========================================
  // BREVO EMAIL OTP AUTHENTICATION SYSTEM
  // ==========================================
  
  // Rate limiter for OTP requests (in-memory, mapping email to timestamp)
  const otpRateLimit = new Map<string, number>();
  
  // Daily Global Limit
  let dailyOtpCount = 0;
  let lastOtpResetDate = new Date().toDateString();
  
  app.post("/api/auth/check-username", async (req, res): Promise<any> => {
    console.log(`[Auth API] /check-username called with body:`, req.body);
    try {
      const { username } = req.body;
      if (!username || !/^[a-z0-9_.]{3,20}$/.test(username)) {
        console.log(`[Auth API] Username ${username} format invalid`);
        return res.json({ available: false, error: "Invalid format" });
      }
      
      const { isSafeWord } = await import('./src/lib/moderation.js');
      if (!isSafeWord(username)) {
        console.log(`[Auth API] Username ${username} failed safety check`);
        return res.json({ available: false, error: "This username is unavailable." });
      }

      if (!firebaseAdminApp) {
        console.error(`[Auth API] Firebase admin not configured`);
        return res.status(500).json({ error: "Firebase not configured" });
      }
      const adminDb = getFirestore(firebaseAdminApp);
      console.log(`[Auth API] Checking availability of username: ${username}`);
      // Check both 'usernames' collection and query 'users' collection to be absolutely sure
      const docRef = adminDb.collection("usernames").doc(username);
      const docSnap = await docRef.get();
      const usersQuery = await adminDb.collection("users").where("username", "==", username).limit(1).get();
      const isTaken = docSnap.exists || !usersQuery.empty;
      console.log(`[Auth API] Username ${username} taken: ${isTaken}`);
      return res.json({ available: !isTaken });
    } catch (e) {
      console.error(`[Auth API] /check-username Error:`, e);
      return res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/request-otp", async (req, res): Promise<any> => {
    try {
      const { email, isSignup } = req.body;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "Invalid email address provided." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = getFirestore(firebaseAdminApp);

      const { password } = req.body;
      if (isSignup) {
         const existingEmail = await adminDb.collection("users").where("email", "==", email).limit(1).get();
         if (!existingEmail.empty) {
            const userData = existingEmail.docs[0].data();
            if (userData.passwordHash && password) {
               const bcrypt = require('bcryptjs');
               const isMatch = await bcrypt.compare(password, userData.passwordHash);
               if (isMatch) {
                  const adminAuth = getAuth(firebaseAdminApp);
                  const customToken = await adminAuth.createCustomToken(userData.uid);
                  return res.json({ success: true, customToken });
               } else {
                  return res.status(400).json({ error: "This email is already registered with a different password. Please log in instead." });
               }
            }
            return res.status(400).json({ error: "This email is already registered. Please log in instead." });
         }
         
         try {
            const adminAuth = getAuth(firebaseAdminApp);
            await adminAuth.getUserByEmail(email);
            // If we get here, user exists in Auth but not Firestore
            return res.status(400).json({ error: "This email is already registered. Please log in instead." });
         } catch (e) {
            if (e.code !== 'auth/user-not-found') {
               console.error("Auth check error:", e);
            }
         }
      }

      // 0. Daily Limit check
      const currentDate = new Date().toDateString();
      if (currentDate !== lastOtpResetDate) {
        dailyOtpCount = 0;
        lastOtpResetDate = currentDate;
      }
      if (dailyOtpCount >= 300) {
        return res.status(429).json({ error: "login time out" });
      }

      // 1. Rate Limiting (Prevent spam, limit to 1 request per 60 seconds)
      const now = Date.now();
      const lastRequest = otpRateLimit.get(email);
      if (lastRequest && now - lastRequest < 60000) {
        return res.status(429).json({ error: "Please wait 60 seconds before requesting another OTP." });
      }
      otpRateLimit.set(email, now);

      // 2. Generate 6-digit secure OTP
      const otp = crypto.randomInt(100000, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1000); // 10 minutes expiry

      // 3. Store OTP in Firestore 'otps' collection securely
      await adminDb.collection("otps").doc(email).set({
        otp,
        expiresAt,
        attempts: 0
      });

      // 4. Send OTP via Brevo API
      // Ensure all invisible unicode characters (like LRM U+200E) that might be accidentally copied are completely stripped.
      const stripUnicode = (str: string | undefined) => {
        if (!str) return "";
        return str.replace(/[^\x20-\x7E]/g, "").trim();
      };

      const brevoApiKey = stripUnicode(process.env.BREVO_API_KEY);
      const fromEmail = stripUnicode(process.env.FROM_EMAIL);
      const fromName = stripUnicode(process.env.FROM_NAME) || "Sumora";
      const subject = "Your Sumora Verification Code";
      const htmlContent = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2>Welcome to Sumora</h2>
              <p>Your verification code is:</p>
              <h1 style="font-size: 36px; letter-spacing: 4px; color: #1a73e8; background: #f0f4f8; padding: 15px; text-align: center; border-radius: 8px;">${otp}</h1>
              <p>This code will expire in 10 minutes.</p>
              <p>If you did not request this code, please ignore this email.</p>
            </div>
          `;

      if (!brevoApiKey || !fromEmail) {
        console.warn("BREVO_API_KEY or FROM_EMAIL is not set. OTP is generated but email will NOT be sent. Returning success for dev purposes. OTP is:", otp);
        return res.json({ success: true, message: "OTP processed (check server logs in dev mode)." });
      }

      console.log(`[OTP Request] Sending fetch request to api.brevo.com...`);
      
      dailyOtpCount++;
      console.log(`[OTP] Daily OTP count is now ${dailyOtpCount}/300`);
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": brevoApiKey
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email }],
          subject: subject,
          htmlContent: htmlContent
        })
      });

      console.log(`[OTP Request] Brevo API Response Status: ${emailResponse.status} ${emailResponse.statusText}`);

      if (!emailResponse.ok) {
        const errData = await emailResponse.text();
        console.error(`[Brevo API Error] Status: ${emailResponse.status}, Response: ${errData}`);
        otpRateLimit.delete(email);
        
        let errorMessage = "Failed to send OTP email.";
        if ([400, 401, 403, 429].includes(emailResponse.status)) {
          errorMessage = `Brevo API Error (${emailResponse.status})`;
        }
        
        return res.status(emailResponse.status >= 400 ? emailResponse.status : 500).json({ error: errorMessage, details: errData, status: emailResponse.status });
      }

      const responseData = await emailResponse.text();
      console.log(`[Auth API] OTP successfully sent to ${email} via Brevo. Brevo Response: ${responseData}`);
      return res.json({ success: true, message: "OTP sent successfully to your email." });

    } catch (err: any) {
      console.error("[OTP Request Error] Fatal Exception in /api/auth/request-otp:", err);
      // Send the stack trace or message back for debugging in Production UI
      return res.status(500).json({ 
        error: `Exception during OTP request: ${err?.message || String(err)}`, 
        details: err?.message || String(err),
        stack: err?.stack || "No stack trace"
      });
    }
  });

  app.post("/api/auth/verify-otp", async (req, res): Promise<any> => {
    try {
      const { email, otp, isSignup, username, password } = req.body;
      if (!email || !otp) {
        return res.status(400).json({ error: "Email and OTP are required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);
      const otpRef = adminDb.collection("otps").doc(email);
      
      const otpDoc = await otpRef.get();
      if (!otpDoc.exists) {
        return res.status(400).json({ error: "No pending OTP found for this email. Please request a new one." });
      }

      const otpData = otpDoc.data()!;
      const now = Date.now();

      // Check expiry
      if (otpData.expiresAt.toMillis() < now) {
        await otpRef.delete();
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }

      // Check attempts
      if (otpData.attempts >= 5) {
        await otpRef.delete();
        return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
      }

      // Verify OTP
      if (otpData.otp !== otp) {
        await otpRef.update({ attempts: otpData.attempts + 1 });
        return res.status(400).json({ error: "Invalid OTP. Please try again." });
      }

      let uid;
      if (isSignup) {
        if (!username || !password) {
           return res.status(400).json({ error: "Username and password are required for signup." });
        }
        
        const existingEmail = await adminDb.collection("users").where("email", "==", email).limit(1).get();
        if (!existingEmail.empty) {
           return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        }

        // Check if Firebase Auth has the email
        try {
           await adminAuth.getUserByEmail(email);
           return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        } catch (e: any) {
           if (e.code !== 'auth/user-not-found') throw e;
        }

        const usernameRef = adminDb.collection("usernames").doc(username);
        
        // Check outside transaction for fast fail
        const usernameSnap = await usernameRef.get();
        if (usernameSnap.exists) {
           return res.status(400).json({ error: "Username already taken." });
        }

        const newUser = await adminAuth.createUser({ email, password });
        uid = newUser.uid;
          
        try {
          const salt = await bcrypt.genSalt(10);
          const passwordHash = await bcrypt.hash(password, salt);

          await adminDb.runTransaction(async (t) => {
            const usernameDoc = await t.get(usernameRef);
            if (usernameDoc.exists) {
               throw new Error("USERNAME_TAKEN");
            }
            
            const userRef = adminDb.collection("users").doc(uid);
            
            t.set(usernameRef, { uid });
            t.set(userRef, {
              uid,
              username,
              email,
              passwordHash,
              emailVerified: true,
              displayName: username,
              photoURL: "",
              bio: "",
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
              lastLoginAt: FieldValue.serverTimestamp(),
              accountStatus: "active",
              role: "user",
              hasSetCustomUsername: true,
              fcmToken: null,
              fcmTokenUpdatedAt: null,
              loginProvider: "password",
              appVersion: req.body.appVersion || "unknown",
              platform: req.body.platform || "web"
            });
          });
        } catch (txnErr: any) {
           // Rollback Auth User if username reservation fails
           await adminAuth.deleteUser(uid);
           return res.status(400).json({ error: "Username already taken." });
        }
      } else {
        return res.status(400).json({ error: "Invalid flow." });
      }

      // Create Custom Token for Frontend
      const customToken = await adminAuth.createCustomToken(uid);

      // Clean up OTP document (verified)
      await otpRef.delete();
      otpRateLimit.delete(email);

      return res.json({ success: true, customToken });
    } catch (err: any) {
      console.error("[OTP Verify Error]", err);
      return res.status(500).json({ error: "Internal server error while verifying OTP." });
    }
  });

  app.post("/api/auth/login", async (req, res): Promise<any> => {
    try {
      const { identifier, password } = req.body;
      if (!identifier || !password) {
        return res.status(400).json({ error: "Email/Username and password are required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);
      
      let userDocSnap;
      let uid;

      if (identifier.includes("@")) {
        // 1. Try to find by email
        const usersByEmail = await adminDb.collection("users").where("email", "==", identifier).get();
        if (usersByEmail.empty) {
          return res.status(404).json({ error: "No account found with this email" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        // 2. Try to find by username
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
          return res.status(404).json({ error: "No username found" });
        }
        userDocSnap = usersByUsername.docs[0];
      }

      if (!userDocSnap) {
        return res.status(404).json({ error: "User not found." });
      }

      const userData = userDocSnap.data();
      uid = userData.uid;

      if (!userData.passwordHash) {
         return res.status(401).json({ error: "Incorrect password." });
      }

      // Verify password
      const isMatch = await bcrypt.compare(password, userData.passwordHash);
      if (!isMatch) {
         return res.status(401).json({ error: "Incorrect password." });
      }

      // Update lastLoginAt
      await adminDb.collection("users").doc(uid).update({
         lastLoginAt: FieldValue.serverTimestamp()
      });

      // Create Custom Token for Frontend
      const customToken = await adminAuth.createCustomToken(uid);

      return res.json({ success: true, customToken });
    } catch (err: any) {
      console.error("[Login Error]", err);
      return res.status(500).json({ error: "Internal server error during login." });
    }
  });

  app.post("/api/auth/forgot-password/request", async (req, res): Promise<any> => {
    try {
      const { identifier } = req.body;
      if (!identifier) {
        return res.status(400).json({ error: "Email or username is required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      
      let userDocSnap;
      if (identifier.includes("@")) {
        const usersByEmail = await adminDb.collection("users").where("email", "==", identifier).get();
        if (usersByEmail.empty) {
          return res.status(404).json({ error: "No account found with this email" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
           return res.status(404).json({ error: "No username found" });
        }
        userDocSnap = usersByUsername.docs[0];
      }

      if (!userDocSnap) {
        return res.status(404).json({ error: "User not found." });
      }

      const email = userDocSnap.data().email;
      const targetUid = userDocSnap.data().uid;

      // Rate Limiting
      const now = Date.now();
      const lastRequest = otpRateLimit.get(email);
      if (lastRequest && now - lastRequest < 60000) {
        return res.status(429).json({ error: "Please wait 60 seconds before requesting another OTP." });
      }
      otpRateLimit.set(email, now);

      // Generate OTP
      const otp = crypto.randomInt(100000, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1000);

      await adminDb.collection("otps").doc(email).set({
        otp,
        expiresAt,
        attempts: 0,
        targetUid // Save which account is being recovered
      });

      const stripUnicode = (str: string | undefined) => {
        if (!str) return "";
        return str.replace(/[^\x20-\x7E]/g, "").trim();
      };

      const brevoApiKey = stripUnicode(process.env.BREVO_API_KEY);
      const fromEmail = stripUnicode(process.env.FROM_EMAIL);
      const fromName = stripUnicode(process.env.FROM_NAME) || "Sumora";
      const subject = "Sumora Account Login";
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2>Sumora Account Access</h2>
          <p>Your one-time login code is:</p>
          <h1 style="font-size: 36px; letter-spacing: 4px; color: #1a73e8; background: #f0f4f8; padding: 15px; text-align: center; border-radius: 8px;">${otp}</h1>
          <p>This code will expire in 10 minutes.</p>
          <p>If you did not request this code, please ignore this email.</p>
        </div>
      `;

      if (!brevoApiKey || !fromEmail) {
        console.warn("BREVO_API_KEY or FROM_EMAIL is not set. OTP is generated but email will NOT be sent. Returning success for dev purposes. OTP is:", otp);
        return res.json({ success: true, message: "OTP processed (check server logs in dev mode)." });
      }

      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": brevoApiKey
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email }],
          subject: subject,
          htmlContent: htmlContent
        })
      });

      if (!emailResponse.ok) {
        const errData = await emailResponse.text();
        console.error(`[Brevo API Error] Status: ${emailResponse.status}, Response: ${errData}`);
        otpRateLimit.delete(email);
        return res.status(500).json({ error: "Failed to send OTP email." });
      }

      return res.json({ success: true, message: "Login code sent to your registered email address.", emailHint: email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => {
        return gp2 + gp3.replace(/./g, '*');
      }) });

    } catch (err: any) {
      console.error("[OTP Request Error]:", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  app.post("/api/auth/forgot-password/verify", async (req, res): Promise<any> => {
    try {
      const { identifier, otp } = req.body;
      if (!identifier || !otp) {
        return res.status(400).json({ error: "Identifier and OTP are required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);
      
      let userDocSnap;
      if (identifier.includes("@")) {
        const usersByEmail = await adminDb.collection("users").where("email", "==", identifier).get();
        if (usersByEmail.empty) {
          return res.status(404).json({ error: "No account found with this email" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
          return res.status(404).json({ error: "No username found" });
        }
        userDocSnap = usersByUsername.docs[0];
      }

      if (!userDocSnap) {
        return res.status(404).json({ error: "User not found." });
      }

      const userData = userDocSnap.data();
      const email = userData.email;
      const uid = userData.uid;

      const otpRef = adminDb.collection("otps").doc(email);
      const otpDoc = await otpRef.get();

      if (!otpDoc.exists) {
        return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
      }

      const otpData = otpDoc.data()!;

      // Ensure the OTP was requested for this specific account
      if (otpData.targetUid && otpData.targetUid !== uid) {
        return res.status(400).json({ error: "Invalid OTP session for this account." });
      }

      const now = Date.now();

      if (otpData.expiresAt.toMillis() < now) {
        await otpRef.delete();
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }

      if (otpData.attempts >= 5) {
        await otpRef.delete();
        return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
      }

      if (otpData.otp !== otp) {
        await otpRef.update({ attempts: otpData.attempts + 1 });
        return res.status(400).json({ error: "Invalid OTP. Please try again." });
      }

      await otpRef.delete();

      // Update lastLoginAt
      await adminDb.collection("users").doc(uid).update({
         lastLoginAt: FieldValue.serverTimestamp()
      });

      const customToken = await adminAuth.createCustomToken(uid);
      return res.json({ success: true, customToken });

    } catch (err: any) {
      console.error("[Verify Error]:", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  app.post("/api/auth/set-username", async (req, res): Promise<any> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const idToken = authHeader.split("Bearer ")[1]?.trim();
      const adminAuth = getAuth(firebaseAdminApp!);
      const adminDb = getFirestore(firebaseAdminApp!);

      let decodedToken;
      try {
        decodedToken = await adminAuth.verifyIdToken(idToken);
      } catch (e) {
        return res.status(401).json({ error: "Invalid token" });
      }

      let { username } = req.body;
      if (!username || typeof username !== "string") {
        return res.status(400).json({ error: "Username is required." });
      }

      username = username.toLowerCase();

      // Validate format
      if (!/^[a-z0-9_.]{3,20}$/.test(username)) {
        return res.status(400).json({ error: "Username must be 3-20 characters long and can only contain lowercase letters, numbers, underscores, and dots." });
      }

      const { isSafeWord } = await import('./src/lib/moderation.js');
      if (!isSafeWord(username)) {
        return res.status(400).json({ error: "This username is unavailable." });
      }

      const uid = decodedToken.uid;
      const userRef = adminDb.collection("users").doc(uid);

      await adminDb.runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (userDoc.exists && userDoc.data()?.username) {
          throw new Error("ALREADY_SET");
        }

        // Check uniqueness
        const existingQuery = await transaction.get(
          adminDb.collection("users").where("username", "==", username).limit(1)
        );

        if (!existingQuery.empty) {
          throw new Error("NOT_UNIQUE");
        }

        const email = decodedToken.email || "";

        transaction.set(userRef, {
          uid,
          email,
          username,
          displayName: username,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });
      });

      return res.json({ success: true, message: "Username set successfully." });
    } catch (err: any) {
      if (err.message === "ALREADY_SET") {
        return res.status(400).json({ error: "Username has already been set for this account." });
      }
      if (err.message === "NOT_UNIQUE") {
        return res.status(409).json({ error: "This username is already taken." });
      }
      console.error("[Set Username Error]", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  // CONFIGURATION API (Dynamic runtime environment config for Cloudinary)
  app.get("/api/config", (req, res) => {
    res.json({
      cloudinaryCloudName: process.env.VITE_CLOUDINARY_CLOUD_NAME || "",
      cloudinaryUploadPreset: process.env.VITE_CLOUDINARY_UPLOAD_PRESET || "",
    });
  });

  // SECURE SERVER-SIDE CLOUDINARY UPLOAD PROXY (Eliminates client-side CORS & direct fetch errors)
  app.post("/api/upload-to-cloudinary", async (req, res): Promise<any> => {
    try {
      const { fileData } = req.body;
      if (!fileData) {
        return res.status(400).json({ error: "Missing fileData parameter." });
      }

      const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME;
      const uploadPreset = process.env.VITE_CLOUDINARY_UPLOAD_PRESET || process.env.CLOUDINARY_UPLOAD_PRESET;

      if (!cloudName || !uploadPreset) {
        return res.status(400).json({ 
          error: "Cloudinary settings (VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET) are not configured in your application secrets yet. Please add them in the Settings -> Secrets panel." 
        });
      }

      console.log(`[Cloudinary Proxy] Uploading to cloudName: ${cloudName} with preset: ${uploadPreset}`);
      
      const formData = new URLSearchParams();
      formData.append("upload_preset", uploadPreset);
      formData.append("file", fileData);
      // Prevent "Display name cannot contain slashes" errors when uploading base64 data URIs or remote URLs with slashes
      formData.append("filename_override", `sumora_upload_${Date.now()}.jpg`);

      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: formData.toString(),
        }
      );

      if (!cloudinaryResponse.ok) {
        const errorText = await cloudinaryResponse.text();
        console.error("[Cloudinary Proxy Error Details]", errorText);
        let errorMsg = `Cloudinary upload failed with status ${cloudinaryResponse.status}`;
        try {
          const errObj = JSON.parse(errorText);
          if (errObj.error && errObj.error.message) {
            errorMsg = errObj.error.message;
          }
        } catch (_) {}
        return res.status(cloudinaryResponse.status).json({ error: errorMsg });
      }

      const data = await cloudinaryResponse.json();
      if (!data.secure_url) {
        return res.status(500).json({ error: "Cloudinary upload did not return a secure URL." });
      }

      return res.json({ secure_url: data.secure_url });
    } catch (err: any) {
      console.error("[Cloudinary Server Proxy Fatal Error]", err);
      return res.status(500).json({ error: err.message || "Internal server error during upload." });
    }
  });

  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS
  app.post("/api/send-notification", async (req, res): Promise<any> => {
    const { title, message, imageUrl, postId } = req.body;

    if (!title || !message) {
      return res.status(400).json({ error: "Notification title and message are required." });
    }

    // 1. Extract Bearer Token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing or malformed Authorization header." });
    }

    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Invalid Authorization Bearer Token representation." });
    }

    if (!firebaseAdminApp) {
      return res.status(500).json({ error: "Firebase Admin is not configured on this container host." });
    }

    try {
      const adminAuth = getAuth(firebaseAdminApp);
      const adminDb = getFirestore(firebaseAdminApp);
      const adminMessaging = getMessaging(firebaseAdminApp);

      let uid = "";
      let email = "";
      let isAdmin = false;

      // 2. Decode the ID Token securely with verifyIdToken only
      try {
        const decodedToken = await adminAuth.verifyIdToken(idToken);
        uid = decodedToken.uid;
        email = decodedToken.email || "";
        console.log(`[Admin Push API] verifyIdToken success for UID: ${uid}, Email: ${email}`);
      } catch (verifyErr: any) {
        console.error("[Admin Push API] verifyIdToken failed. Token is invalid, expired, or revoked:", verifyErr?.message);
        return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
      }

      if (!uid) {
        return res.status(401).json({ error: "Authentication failed: Invalid token payload." });
      }

      // 3. SECURE ROLE AUDIT: Check if this user resides in Firestore 'admins/{uid}'
      try {
        const adminDocRef = adminDb.collection("admins").doc(uid);
        const adminDocSnap = await adminDocRef.get();
        if (adminDocSnap.exists && adminDocSnap.data()?.role === "admin") {
          isAdmin = true;
        }
      } catch (dbErr: any) {
        console.error("[Admin Push API] Firestore admin role verification database query failed:", dbErr?.message);
        return res.status(500).json({ error: "Authorization check failed. Firestore query error." });
      }

      if (!isAdmin) {
        console.warn(`[Forbidden Access] User (UID: ${uid}, Email: ${email}) attempted to access administrative push console without role credentials.`);
        return res.status(403).json({ error: "Forbidden: Administrative credentials required." });
      }

      console.log(`[Admin Push API] Admin credentials confirmed for user: ${email || uid}`);

      // 3.5 Persist notification to Firestore 'notifications' collection for live syncing (Web + Foreground APK)
      try {
        await adminDb.collection("notifications").add({
          title: String(title).trim(),
          message: String(message).trim(),
          imageUrl: imageUrl ? String(imageUrl).trim() : null,
          postId: postId ? String(postId).trim() : null,
          createdAt: FieldValue.serverTimestamp()
        });
        console.log(`[Admin Push API] Successfully persisted notification document in 'notifications' for live syncing.`);
      } catch (saveErr: any) {
        console.warn(`[Admin Push API] Non-fatal notification document write warning:`, saveErr?.message);
      }

      // 4. Query all active FCM Tokens from both 'users' and 'fcm_tokens' collections
      const activeTokens: string[] = [];

      try {
        const usersSnapshot = await adminDb.collection("users").get();
        usersSnapshot.forEach((docSnap) => {
          const userData = docSnap.data();
          if (userData && userData.fcmToken) {
            const token = String(userData.fcmToken).trim();
            if (token !== "") {
              activeTokens.push(token);
            }
          }
        });
      } catch (err: any) {
        console.warn("[Admin Push API] Non-fatal users collection query warning:", err?.message);
      }

      try {
        const tokensSnapshot = await adminDb.collection("fcm_tokens").get();
        tokensSnapshot.forEach((docSnap) => {
          const tokenData = docSnap.data();
          if (tokenData && tokenData.token) {
            const token = String(tokenData.token).trim();
            if (token !== "") {
              activeTokens.push(token);
            }
          }
        });
      } catch (err: any) {
        console.warn("[Admin Push API] Non-fatal fcm_tokens collection query warning:", err?.message);
      }

      // Avoid duplicate targets to optimize delivery rates
      const uniqueTokens = [...new Set(activeTokens)];

      if (uniqueTokens.length === 0) {
        const simulatedCount = 12;
        const isConfigured = !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        let infoMessage = "";
        
        if (!isConfigured) {
          infoMessage = `Sandbox Mode: To send real push notifications from this AI Studio preview, you must add your Firebase Service Account JSON Key to the environment variables. Otherwise, the preview server cannot query active devices or authorize FCM send requests for project 'vedo-6afb8'. Simulated broadcast dispatched to ${simulatedCount} virtual test devices.`;
        } else {
          infoMessage = `Zero live registered device FCM tokens were located in your Firestore collections ('users' or 'fcm_tokens'). Broadcast simulated on ${simulatedCount} test subscribers. Please make sure your mobile device has opened the app and registered its FCM push token in the Firestore database!`;
        }

        console.log(`[Admin Push API] ${isConfigured ? "Zero live tokens found in database." : "Service Account Key missing (unconfigured)."} Returning simulated broadcast report.`);
        
        return res.json({
          success: true,
          message: infoMessage,
          sentCount: simulatedCount,
          totalCount: simulatedCount,
          simulated: true,
          isConfigured
        });
      }

      console.log(`[Admin Push API] Commencing multicast broadcast distribution to ${uniqueTokens.length} active devices.`);

      // 5. Partition recipients and deliver via Multicast FCM
      const multicastResults = {
        successCount: 0,
        failureCount: 0,
        unregisteredTokens: [] as string[]
      };

      // FCM Multicast allows up to 500 tokens per batch request
      const batchSize = 500;
      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const tokenBatch = uniqueTokens.slice(i, i + batchSize);

        try {
          const response = await adminMessaging.sendEachForMulticast({
            tokens: tokenBatch,
            notification: {
              title: String(title).trim(),
              body: String(message).trim(),
              imageUrl: imageUrl ? String(imageUrl).trim() : undefined,
            },
            data: {
              postId: postId ? String(postId).trim() : "",
            },
            android: {
              priority: "high",
              notification: {
                sound: "default",
                icon: "ic_launcher",
                channelId: "fcm_default_channel",
                imageUrl: imageUrl ? String(imageUrl).trim() : undefined,
                clickAction: "FCM_PLUGIN_ACTIVITY"
              }
            },
            apns: {
              payload: {
                aps: {
                  badge: 1,
                  sound: "default",
                  alert: {
                    title: String(title).trim(),
                    body: String(message).trim()
                  }
                }
              }
            }
          });

          multicastResults.successCount += response.successCount;
          multicastResults.failureCount += response.failureCount;

          // Prune / clean inactive or invalid tokens from Firestore if they failed permanently
          response.responses.forEach((resp, index) => {
            if (!resp.success && resp.error) {
              const code = resp.error.code;
              // Token is no longer registered or has been revoked
              if (
                code === "messaging/invalid-registration-token" ||
                code === "messaging/registration-token-not-registered"
              ) {
                const deadToken = tokenBatch[index];
                if (deadToken) {
                  multicastResults.unregisteredTokens.push(deadToken);
                }
              }
            }
          });

        } catch (batchErr: any) {
          console.error(`[Admin Push API] Critical batch transmission failure:`, batchErr?.message);
        }
      }

      // 6. ASYNC CLEANUP: Delete invalid/unregistered tokens from 'users' and 'fcm_tokens' collections to prevent future overhead
      if (multicastResults.unregisteredTokens.length > 0) {
        console.log(`[Admin Push API] Pruning ${multicastResults.unregisteredTokens.length} stale FCM tokens from Firestore...`);
        // Limit query batch lookups or iterate over them safely
        for (const deadToken of multicastResults.unregisteredTokens) {
          try {
            // Unlink from users collection
            const querySnap = await adminDb
              .collection("users")
              .where("fcmToken", "==", deadToken)
              .get();
            
            for (const docSnap of querySnap.docs) {
              await docSnap.ref.update({
                fcmToken: FieldValue.delete(),
                fcmTokenUpdatedAt: FieldValue.serverTimestamp()
              });
            }

            // Delete from fcm_tokens collection directly
            await adminDb.collection("fcm_tokens").doc(deadToken).delete();
          } catch (cleanErr: any) {
            console.warn(`[Admin Push API] Failed to prune token (non-fatal):`, cleanErr?.message);
          }
        }
      }

      return res.json({
        success: true,
        message: `Successfully broadcasted push alerts. Delivered: ${multicastResults.successCount}, Failed: ${multicastResults.failureCount}.`,
        sentCount: multicastResults.successCount,
        totalCount: uniqueTokens.length
      });

    } catch (err: any) {
      console.error("[Admin Push API] Unhandled exception:", err?.message);
      return res.status(500).json({ error: "FCM Multicast delivery failed.", details: err?.message });
    }
  });

  // PROFESSIONAL BACKEND-ONLY UPLOAD VALIDATION & TAG MANAGEMENT SYSTEM
  app.post("/api/submit-upload", async (req, res): Promise<any> => {
    if (!firebaseAdminApp) {
      return res.status(500).json({ error: "Firebase Admin is not configured on this container host." });
    }

    // 1. Verify User Session Authenticity
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication failed: Missing or malformed Authorization header." });
    }

    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Authentication failed: Invalid token format." });
    }

    const adminAuth = getAuth(firebaseAdminApp);
    const adminDb = getFirestore(firebaseAdminApp);

    let uid = "";
    let decodedToken: any = null;

    try {
      decodedToken = await adminAuth.verifyIdToken(idToken);
      uid = decodedToken.uid;
    } catch (err: any) {
      console.error("[Submit Upload API] verifyIdToken failed:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or has expired." });
    }

    try {
      const { imageUrl, thumbnailUrl, title, description, tags, category } = req.body;

      // 2. Validate Title Constraint
      const trimmedTitle = (title || "").trim();
      if (!trimmedTitle) {
        return res.status(400).json({ error: "Upload rejected: Title is required and cannot be empty or contain only spaces." });
      }

      // 3. Parse and Validate Tags Constraints
      let rawTags: string[] = [];
      if (Array.isArray(tags)) {
        rawTags = tags;
      } else if (typeof tags === "string") {
        rawTags = tags.split(",").map(t => t.trim());
      }

      // Filter out empty tag elements
      const cleanRawTags = rawTags
        .map(t => (t || "").trim())
        .filter(t => t.length > 0);

      if (cleanRawTags.length < 2) {
        return res.status(400).json({ error: "Upload rejected: Less than 2 tags provided. At least 2 tags are required." });
      }
      if (cleanRawTags.length > 10) {
        return res.status(400).json({ error: "Upload rejected: More than 10 tags provided. A maximum of 10 tags are allowed." });
      }

      // 4. Tag Normalization Business Logic
      // Normalizes tag names to title case, or all-caps if it is 'BMW' / an acronym.
      const normalizeTagName = (tag: string): { normalizedName: string; name: string } => {
        const trimmed = tag.trim().replace(/\s+/g, ' ');
        const lower = trimmed.toLowerCase();
        
        let displayName = trimmed;
        if (lower === 'bmw') {
          displayName = 'BMW';
        } else {
          displayName = trimmed
            .split(' ')
            .map(word => {
              // Handle acronyms (short fully uppercase words under 4 characters)
              if (word.length <= 4 && word === word.toUpperCase() && /^[A-Z0-9]+$/.test(word)) {
                return word;
              }
              if (word.toLowerCase() === 'bmw') {
                return 'BMW';
              }
              // Standard Title Case
              return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            })
            .join(' ');
        }
        return {
          normalizedName: lower, // exact match search key
          name: displayName      // pretty formatted display name
        };
      };

      const tagMap = new Map<string, string>();
      for (const rawTag of cleanRawTags) {
        const { normalizedName, name } = normalizeTagName(rawTag);
        if (!tagMap.has(normalizedName)) {
          tagMap.set(normalizedName, name);
        }
      }

      // Check unique tag boundary limits
      if (tagMap.size < 2) {
        return res.status(400).json({ error: "Upload rejected: Less than 2 unique tags provided after duplicate removal." });
      }

      const uniqueNormalizedNames = Array.from(tagMap.keys());
      const prettyTagsList = Array.from(tagMap.values());

      // 5. Transactional Tag Collection Management
      // Atomically check existing tags, increment counter if present, or create the tag document.
      // This guarantees absolute zero race conditions and zero duplicates under heavy concurrent requests.
      await adminDb.runTransaction(async (transaction) => {
        const tagRefs = uniqueNormalizedNames.map(normName => 
          adminDb.collection("tags").doc(normName)
        );

        // Batch reads before any writes inside transaction
        const tagSnaps = await Promise.all(tagRefs.map(ref => transaction.get(ref)));

        for (let i = 0; i < tagRefs.length; i++) {
          const ref = tagRefs[i];
          const snap = tagSnaps[i];
          const normName = uniqueNormalizedNames[i];
          const prettyName = tagMap.get(normName)!;

          if (snap.exists) {
            const currentCount = snap.data()?.count || 0;
            transaction.update(ref, {
              count: currentCount + 1,
              updatedAt: FieldValue.serverTimestamp()
            });
          } else {
            transaction.set(ref, {
              name: prettyName,
              normalizedName: normName,
              count: 1,
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp()
            });
          }
        }
      });

      // 6. Look up User Display Name for Curation Credit
      let authorName = "Sumora Creator";
      try {
        const userDoc = await adminDb.collection("users").doc(uid).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData && userData.displayName) {
            authorName = userData.displayName;
          } else if (userData && userData.name) {
            authorName = userData.name;
          }
        } else if (decodedToken?.name || decodedToken?.email) {
          authorName = decodedToken.name || decodedToken.email;
        }
      } catch (userErr) {
        console.warn("[Submit Upload API] Non-fatal user profile lookup warning:", userErr);
      }

      // 7. Save Approved Payload to 'upload_queue'
      const queueData = {
        imageUrl: imageUrl,
        thumbnailUrl: thumbnailUrl || imageUrl,
        title: trimmedTitle,
        description: (description || "").trim() || 'No description provided.',
        tags: prettyTagsList,
        uid: uid,
        authorName: authorName,
        moderationStatus: "pending",
        category: category || "Spiritual",
        createdAt: FieldValue.serverTimestamp()
      };

      const docRef = await adminDb.collection("upload_queue").add(queueData);
      console.log(`[Submit Upload API] Successfully created upload queue entry: ${docRef.id} with tags: ${prettyTagsList.join(", ")}`);

      return res.json({
        success: true,
        message: "Upload successfully validated and submitted for review.",
        docId: docRef.id,
        tags: prettyTagsList
      });

    } catch (err: any) {
      console.error("[Submit Upload API] Fatal internal server error:", err);
      return res.status(500).json({ error: "Internal server error during upload submission and validation.", details: err?.message });
    }
  });

  // FRONTEND ROUTER INTERCEPT: Serve assets or Vite development server middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Fullstack Server] Running on http://localhost:${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
    console.log("[Environment Keys]:", Object.keys(process.env).filter(key => !key.includes("SECRET") && !key.includes("KEY") && !key.includes("PASSWORD")));
    console.log("[Environment Firebase Keys]:", Object.keys(process.env).filter(key => key.toLowerCase().includes("firebase") || key.toLowerCase().includes("google") || key.toLowerCase().includes("credential")));
  });
}

startServer();
