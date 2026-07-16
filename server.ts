import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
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

  // Disable powered by header for security
  app.disable("x-powered-by");

  // Secure HTTP headers middleware
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    }
    next();
  });
  
  // Request Logging
  app.use((req, res, next) => {
    console.log(`[Express] incoming request: ${req.method} ${req.url}`);
    next();
  });

  // Global parse middlewares with elevated size limits to handle image base64 uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Strict Parameter Type Sanitization Middleware (Prevents prototype pollution and NoSQL Injection)
  app.use((req, res, next) => {
    if (req.body && typeof req.body === "object") {
      const keysToSanitize = ["email", "username", "password", "otp", "identifier", "token", "targetUid"];
      for (const key of keysToSanitize) {
        if (req.body[key] !== undefined && req.body[key] !== null) {
          if (typeof req.body[key] !== "string" && typeof req.body[key] !== "boolean") {
            return res.status(400).json({ error: `Security validation failed: '${key}' must be a flat primitive type.` });
          }
        }
      }
    }
    next();
  });

  app.use(cookieParser());

  // HEALTH CHECK
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", stage: process.env.NODE_ENV || "development" });
  });

  // ==========================================
  // REAL-TIME MEMORY CACHE FOR PAGES (REDUCES FIRESTORE READ OPERATIONS)
  // ==========================================
  const pagesCache = new Map<string, any>();

  const initPagesCache = () => {
    try {
      const adminDb = getFirestore();
      console.log("[Pages Cache] Initializing real-time Firestore listener on 'pages' collection...");
      
      adminDb.collection("pages").onSnapshot((snapshot) => {
        console.log(`[Pages Cache] Received Firestore update for 'pages' collection. Document count: ${snapshot.size}`);
        pagesCache.clear();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          pagesCache.set(docSnap.id, {
            id: docSnap.id,
            title: data.title || "",
            content: data.content || "",
            version: data.version || "",
            published: data.published ?? true,
            lastUpdated: data.lastUpdated ? (data.lastUpdated.toDate ? data.lastUpdated.toDate() : data.lastUpdated) : null
          });
        });
        console.log(`[Pages Cache] Cache successfully updated with ${pagesCache.size} pages.`);
      }, (err) => {
        console.error("[Pages Cache] Error in Firestore 'pages' listener:", err);
      });
    } catch (error: any) {
      console.error("[Pages Cache] Failed to initialize pages cache:", error?.message);
    }
  };

  initPagesCache();

  // GET /api/pages - Returns the full cached list of published pages with content (allows direct prefetching)
  app.get("/api/pages", (req, res) => {
    const list: any[] = [];
    pagesCache.forEach((page) => {
      if (page.published) {
        list.push({
          id: page.id,
          title: page.title,
          content: page.content,
          version: page.version,
          published: page.published
        });
      }
    });
    return res.json(list);
  });

  // GET /api/pages/:id - Returns specific cached page by ID
  app.get("/api/pages/:id", (req, res) => {
    const { id } = req.params;
    const page = pagesCache.get(id);
    if (!page) {
      return res.status(404).json({ error: `Page '${id}' not found in server cache.` });
    }
    return res.json(page);
  });

  // ==========================================
  // REAL-TIME MEMORY CACHE FOR POSTS & DELETED PINS (REDUCES FIRESTORE READ OPERATIONS)
  // ==========================================
  const postsCache = new Map<string, any>();
  const deletedPinsCache = new Set<string>();

  const initPostsAndDeletedCache = () => {
    try {
      const adminDb = getFirestore();
      console.log("[Posts Cache] Initializing real-time Firestore listener on 'posts' collection...");
      
      adminDb.collection("posts").onSnapshot((snapshot) => {
        console.log(`[Posts Cache] Received Firestore update for 'posts' collection. Document count: ${snapshot.size}`);
        postsCache.clear();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          postsCache.set(docSnap.id, {
            id: docSnap.id,
            title: data.title || "",
            description: data.caption || data.description || "",
            imageUrl: data.imageUrl || "",
            thumbnailUrl: data.thumbnailUrl || undefined,
            category: data.category || "All",
            tags: data.tags || [],
            likesCount: data.likesCount || 0,
            comments: data.comments || [],
            author: data.author || {
              name: "System Admin",
              avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop"
            },
            aspectRatio: data.aspectRatio || "aspect-[3/4]",
            createdAt: data.createdAt ? (data.createdAt.toDate ? data.createdAt.toDate() : data.createdAt) : new Date()
          });
        });
        console.log(`[Posts Cache] Cache successfully updated with ${postsCache.size} posts.`);
      }, (err) => {
        console.error("[Posts Cache] Error in Firestore 'posts' listener:", err);
      });

      console.log("[Deleted Pins Cache] Initializing Firestore listener on 'deleted_pins' collection...");
      adminDb.collection("deleted_pins").onSnapshot((snapshot) => {
        deletedPinsCache.clear();
        snapshot.forEach((docSnap) => {
          deletedPinsCache.add(docSnap.id);
        });
        console.log(`[Deleted Pins Cache] Cache successfully updated with ${deletedPinsCache.size} deleted pin IDs.`);
      }, (err) => {
        console.error("[Deleted Pins Cache] Error in Firestore listener:", err);
      });

    } catch (error: any) {
      console.error("[Posts Cache] Failed to initialize posts/deleted cache:", error?.message);
    }
  };

  initPostsAndDeletedCache();

  // POST /api/user-interest - Returns smart personalized feed recommended for the user (using Combined Interest Score)
  app.post("/api/user-interest", (req, res) => {
    try {
      const { userId, signals, excludePinIds } = req.body || {};
      const sig = signals || {};
      
      const viewDurations = sig.viewDurations || {};
      const savedPinIds = sig.savedPinIds || [];
      const downloadedPinIds = sig.downloadedPinIds || [];
      const sharedPinIds = sig.sharedPinIds || [];
      const openedPinIds = sig.openedPinIds || [];
      const categoryClicks = sig.categoryClicks || {};
      const tagClicks = sig.tagClicks || {};
      const searchQueries = sig.searchQueries || [];
      
      // Calculate category frequencies from saved, downloaded, shared, opened pins
      const derivedCategoryFreqs: Record<string, number> = {};
      const derivedTagFreqs: Record<string, number> = {};

      const excludeSet = new Set(excludePinIds || []);
      const allActivePosts = Array.from(postsCache.values()).filter(p => !deletedPinsCache.has(p.id) && !excludeSet.has(p.id));

      // Build category frequencies
      const countFreq = (pinId: string, multiplier: number) => {
        const p = postsCache.get(pinId);
        if (p) {
          derivedCategoryFreqs[p.category] = (derivedCategoryFreqs[p.category] || 0) + multiplier;
          if (p.tags && Array.isArray(p.tags)) {
            p.tags.forEach((tag: string) => {
              if (tag) {
                derivedTagFreqs[tag] = (derivedTagFreqs[tag] || 0) + multiplier;
              }
            });
          }
        }
      };

      savedPinIds.forEach((id: string) => countFreq(id, 3));
      downloadedPinIds.forEach((id: string) => countFreq(id, 2));
      sharedPinIds.forEach((id: string) => countFreq(id, 2));
      openedPinIds.forEach((id: string) => countFreq(id, 1));

      // Calculate Combined Interest Score for each active post
      const scoredPosts = allActivePosts.map(p => {
        let score = 0;

        // 1. Category click weight
        const catClickCount = categoryClicks[p.category] || 0;
        score += catClickCount * 150;

        // 2. Derived category frequency weight
        const catFreq = derivedCategoryFreqs[p.category] || 0;
        score += catFreq * 100;

        // 3. Tag click weight
        if (p.tags && Array.isArray(p.tags)) {
          p.tags.forEach((tag: string) => {
            const tagClickCount = tagClicks[tag] || 0;
            score += tagClickCount * 80;

            const tagFreq = derivedTagFreqs[tag] || 0;
            score += tagFreq * 50;
          });
        }

        // 4. Search Query match
        if (searchQueries.length > 0) {
          const lowerTitle = p.title.toLowerCase();
          const lowerDesc = p.description.toLowerCase();
          searchQueries.forEach((q: string) => {
            if (q) {
              const lowerQ = q.toLowerCase();
              if (lowerTitle.includes(lowerQ) || lowerDesc.includes(lowerQ)) {
                score += 250;
              }
              if (p.tags && Array.isArray(p.tags)) {
                p.tags.forEach((tag: string) => {
                  if (tag && tag.toLowerCase().includes(lowerQ)) {
                    score += 200;
                  }
                });
              }
            }
          });
        }

        // 5. Specific interaction with this specific pin
        const viewDuration = viewDurations[p.id] || 0;
        if (viewDuration > 0) {
          score += Math.min(viewDuration / 1000, 30) * 15;
          if (!savedPinIds.includes(p.id) && viewDuration < 15000) {
            score -= 100;
          }
        } else if (openedPinIds.includes(p.id)) {
          score -= 50;
        }

        if (savedPinIds.includes(p.id)) score += 500;
        if (downloadedPinIds.includes(p.id)) score += 400;
        if (sharedPinIds.includes(p.id)) score += 300;

        // 6. Introduce small randomness for serendipity (higher when manually refreshing)
        const randomRange = req.body?.refresh ? 250 : 25;
        score += Math.random() * randomRange;

        return { post: p, score };
      });

      // Sort posts by score descending
      scoredPosts.sort((a, b) => b.score - a.score);

      // Return the top 24 recommended posts to allow caching 10 + progressive loading 14
      const recommended = scoredPosts.slice(0, 24).map(item => item.post);

      // If we don't have enough posts, fallback to recent posts
      if (recommended.length < 10) {
        const sortedByDate = [...allActivePosts].sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        });
        const extra = sortedByDate.slice(0, 24 - recommended.length);
        extra.forEach(p => {
          if (!recommended.some(r => r.id === p.id)) {
            recommended.push(p);
          }
        });
      }

      return res.json({ success: true, recommendedFeed: recommended.slice(0, 24) });
    } catch (err: any) {
      console.error("[User Interest API Error]:", err);
      const allActive = Array.from(postsCache.values()).filter(p => !deletedPinsCache.has(p.id));
      return res.json({ success: false, recommendedFeed: allActive.slice(0, 24), error: err?.message });
    }
  });

  // ==========================================
  // BREVO EMAIL OTP AUTHENTICATION SYSTEM
  // ==========================================
  
  // Rate limiter for OTP requests (in-memory, mapping email to timestamp)
  const otpRateLimit = new Map<string, number>();
  const ipRateLimit = new Map<string, number>();
  const failedLoginAttempts = new Map<string, { count: number; lockoutUntil: number }>();
  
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
            return res.status(400).json({ error: "ALREADY_REGISTERED", message: "You already have an account! Please sign in from here." });
         }
         
         try {
            const adminAuth = getAuth(firebaseAdminApp);
            await adminAuth.getUserByEmail(email);
            // If we get here, user exists in Auth but not Firestore
            return res.status(400).json({ error: "ALREADY_REGISTERED", message: "You already have an account! Please sign in from here." });
         } catch (e: any) {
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

      const now = Date.now();

      // IP Rate Limiting (Prevent IP-based spam)
      const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
      const lastIpRequest = ipRateLimit.get(String(ip));
      if (lastIpRequest && now - lastIpRequest < 30000) { // 30 seconds limit per IP
        return res.status(429).json({ error: "Too many OTP requests from this connection. Please wait 30 seconds." });
      }
      ipRateLimit.set(String(ip), now);

      // 1. Rate Limiting (Prevent spam, limit to 1 request per 60 seconds)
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
      
      try {
        await adminDb.runTransaction(async (transaction) => {
          const otpDoc = await transaction.get(otpRef);
          if (!otpDoc.exists) {
            throw new Error("NO_OTP");
          }
          const otpData = otpDoc.data()!;
          const now = Date.now();
          if (otpData.expiresAt.toMillis() < now) {
            transaction.delete(otpRef);
            throw new Error("EXPIRED");
          }
          if (otpData.attempts >= 5) {
            transaction.delete(otpRef);
            throw new Error("TOO_MANY_ATTEMPTS");
          }
          if (otpData.otp !== otp) {
            transaction.update(otpRef, { attempts: otpData.attempts + 1 });
            throw new Error("INVALID_OTP");
          }
          // On successful verification, delete the OTP document inside the transaction
          transaction.delete(otpRef);
        });
      } catch (e: any) {
        if (e.message === "NO_OTP") {
          return res.status(400).json({ error: "No pending OTP found for this email. Please request a new one." });
        }
        if (e.message === "EXPIRED") {
          return res.status(400).json({ error: "OTP has expired. Please request a new one." });
        }
        if (e.message === "TOO_MANY_ATTEMPTS") {
          return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
        }
        if (e.message === "INVALID_OTP") {
          return res.status(400).json({ error: "Invalid OTP. Please try again." });
        }
        throw e;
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

      // Clean up OTP rate limits (verified)
      otpRateLimit.delete(email);

      return res.json({ success: true, customToken });
    } catch (err: any) {
      console.error("[OTP Verify Error]", err);
      return res.status(500).json({ error: "Internal server error while verifying OTP." });
    }
  });

  app.post("/api/auth/login", async (req, res): Promise<any> => {
    try {
      console.log(`[Login] Request received`);
      const { identifier, password } = req.body;
      if (!identifier || !password) {
        console.log(`[Login] Missing identifier or password`);
        return res.status(400).json({ error: "Email/Username and password are required." });
      }

      const loginKey = String(identifier).toLowerCase().trim();

      // Check account lockout
      const failedData = failedLoginAttempts.get(loginKey);
      if (failedData && failedData.lockoutUntil > Date.now()) {
        const remainingMinutes = Math.ceil((failedData.lockoutUntil - Date.now()) / 60000);
        return res.status(429).json({ error: `Too many failed login attempts. Account is locked. Please try again after ${remainingMinutes} minutes.` });
      }

      // IP Rate Limit for Login requests
      const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
      const lastIpLogin = ipRateLimit.get("login_" + String(ip));
      if (lastIpLogin && Date.now() - lastIpLogin < 2000) { // 2 seconds limit per IP
        return res.status(429).json({ error: "Please wait 2 seconds between login requests." });
      }
      ipRateLimit.set("login_" + String(ip), Date.now());

      console.log(`[Login] Attempting login for identifier: ${identifier}`);

      if (!firebaseAdminApp) {
        console.log(`[Login] Firebase Admin not configured`);
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);
      
      let userDocSnap;
      let uid;

      const incrementFailedAttempts = () => {
        const currentFailed = failedLoginAttempts.get(loginKey) || { count: 0, lockoutUntil: 0 };
        const newCount = currentFailed.count + 1;
        let lockoutUntil = 0;
        if (newCount >= 5) {
          lockoutUntil = Date.now() + 15 * 60 * 1000; // 15 minutes lockout
        }
        failedLoginAttempts.set(loginKey, { count: newCount, lockoutUntil });
        return { count: newCount, locked: newCount >= 5 };
      };

      if (identifier.includes("@")) {
        console.log(`[Login] Searching by email: ${identifier}`);
        const usersByEmail = await adminDb.collection("users").where("email", "==", identifier).get();
        if (usersByEmail.empty) {
          console.log(`[Login] No account found with email: ${identifier}`);
          incrementFailedAttempts();
          return res.status(404).json({ error: "No account found with this email" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        console.log(`[Login] Searching by username: ${identifier.toLowerCase()}`);
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
          console.log(`[Login] No account found with username: ${identifier.toLowerCase()}`);
          incrementFailedAttempts();
          return res.status(404).json({ error: "No username found" });
        }
        userDocSnap = usersByUsername.docs[0];
      }

      if (!userDocSnap) {
        console.log(`[Login] userDocSnap is null`);
        incrementFailedAttempts();
        return res.status(404).json({ error: "User not found." });
      }

      const userData = userDocSnap.data();
      uid = userData.uid;
      console.log(`[Login] User found in users collection with UID: ${uid}`);

      if (!userData.passwordHash) {
         console.log(`[Login] No passwordHash in user document for UID: ${uid}`);
         incrementFailedAttempts();
         return res.status(401).json({ error: "Incorrect password." });
      }

      const isMatch = await bcrypt.compare(password, userData.passwordHash);
      if (!isMatch) {
         console.log(`[Login] Password mismatch for UID: ${uid}`);
         const result = incrementFailedAttempts();
         if (result.locked) {
           return res.status(429).json({ error: "Too many failed login attempts. This account has been locked for 15 minutes." });
         }
         return res.status(401).json({ error: "Incorrect password." });
      }

      // Successful login - clear failed attempts tracking
      failedLoginAttempts.delete(loginKey);

      console.log(`[Login] Login Success`);
      console.log(`[Login] Password Verified`);
      console.log(`[Admin] UID = ${uid}`);
      console.log(`[Admin] Reading admins/${uid}`);
      
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();
      
      console.log(`[Admin] Document Exists = ${adminDocSnap.exists}`);
      
      let isAdmin = false;
      let isSuperAdmin = false;
      
      if (adminDocSnap.exists) {
        const adminData = adminDocSnap.data();
        console.log(`[Admin] Document Data =`, adminData);
        console.log(`[Admin] role = ${adminData?.role}`);
        console.log(`[Admin] isActive = ${adminData?.isActive}`);
        console.log(`[Admin] isSuperAdmin = ${adminData?.isSuperAdmin}`);
        
        if (adminData?.role === "admin" && adminData?.isActive === true) {
           isAdmin = true;
           isSuperAdmin = adminData?.isSuperAdmin === true;
           console.log(`[Admin] Access Granted`);
         } else {
           console.log(`[Admin] Access Denied`);
         }
      } else {
        console.log(`[Admin] Access Denied`);
        // Auto-grant for specific emails
        const emailLower = userData?.email?.toLowerCase() || "";
        if (emailLower === "joshihimanshu8469@gmail.com" || emailLower === "harivant77@gmail.com") {
          console.log(`[Admin] Auto-granting admin to login user: ${emailLower}`);
          await adminDocRef.set({
            role: "admin",
            isActive: true,
            isSuperAdmin: true,
            email: emailLower,
            createdAt: new Date().toISOString()
          });
          isAdmin = true;
          isSuperAdmin = true;
        }
      }

      await adminDb.collection("users").doc(uid).update({
         lastLoginAt: FieldValue.serverTimestamp()
      });

      const customToken = await adminAuth.createCustomToken(uid);
      return res.json({ success: true, customToken, isAdmin, isSuperAdmin });
    } catch (err: any) {
      console.error("[Login Error] Stack Trace:\n", err.stack || err);
      return res.status(500).json({ error: err.stack || err.message || "Internal server error during login." });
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
          return res.status(404).json({ error: "यह ईमेल आईडी डेटाबेस में रजिस्टर्ड नहीं है। (This email address is not registered in our database.)" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
           return res.status(404).json({ error: "यह यूज़रनेम डेटाबेस में रजिस्टर्ड नहीं है। (This username is not registered in our database.)" });
        }
        userDocSnap = usersByUsername.docs[0];
      }

      if (!userDocSnap) {
        return res.status(404).json({ error: "यूज़र नहीं मिला। (User not found.)" });
      }

      const email = userDocSnap.data().email;
      const targetUid = userDocSnap.data().uid;

      // Rate Limiting
      const now = Date.now();

      // IP Rate Limiting (Prevent IP-based spam)
      const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
      const lastIpRequest = ipRateLimit.get(String(ip));
      if (lastIpRequest && now - lastIpRequest < 30000) { // 30 seconds limit per IP
        return res.status(429).json({ error: "Too many OTP requests from this connection. Please wait 30 seconds." });
      }
      ipRateLimit.set(String(ip), now);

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

      try {
        await adminDb.runTransaction(async (transaction) => {
          const otpDoc = await transaction.get(otpRef);
          if (!otpDoc.exists) {
            throw new Error("NO_OTP");
          }
          const otpData = otpDoc.data()!;
          if (otpData.targetUid && otpData.targetUid !== uid) {
            throw new Error("INVALID_SESSION");
          }
          const now = Date.now();
          if (otpData.expiresAt.toMillis() < now) {
            transaction.delete(otpRef);
            throw new Error("EXPIRED");
          }
          if (otpData.attempts >= 5) {
            transaction.delete(otpRef);
            throw new Error("TOO_MANY_ATTEMPTS");
          }
          if (otpData.otp !== otp) {
            transaction.update(otpRef, { attempts: otpData.attempts + 1 });
            throw new Error("INVALID_OTP");
          }
          // Delete on successful validation
          transaction.delete(otpRef);
        });
      } catch (e: any) {
        if (e.message === "NO_OTP") {
          return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
        }
        if (e.message === "INVALID_SESSION") {
          return res.status(400).json({ error: "Invalid OTP session for this account." });
        }
        if (e.message === "EXPIRED") {
          return res.status(400).json({ error: "OTP has expired. Please request a new one." });
        }
        if (e.message === "TOO_MANY_ATTEMPTS") {
          return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
        }
        if (e.message === "INVALID_OTP") {
          return res.status(400).json({ error: "Invalid OTP. Please try again." });
        }
        throw e;
      }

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

  app.post("/api/auth/check-email", async (req, res): Promise<any> => {
    console.log(`[Auth API] /check-email called with body:`, req.body);
    try {
      const { email } = req.body;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.json({ registered: false, error: "Invalid email format" });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      const usersByEmail = await adminDb.collection("users").where("email", "==", email).limit(1).get();
      if (!usersByEmail.empty) {
        return res.json({ registered: true });
      }

      try {
        await adminAuth.getUserByEmail(email);
        return res.json({ registered: true });
      } catch (e: any) {
        if (e.code !== 'auth/user-not-found') {
          console.error("Auth check email error:", e);
        }
      }

      return res.json({ registered: false });
    } catch (e) {
      console.error(`[Auth API] /check-email Error:`, e);
      return res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/forgot-password/verify-otp-only", async (req, res): Promise<any> => {
    console.log(`[Auth API] /forgot-password/verify-otp-only called`);
    try {
      const { identifier, otp } = req.body;
      if (!identifier || !otp) {
        return res.status(400).json({ error: "Identifier and OTP are required." });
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

      const userData = userDocSnap.data();
      const email = userData.email;
      const uid = userData.uid;

      const otpRef = adminDb.collection("otps").doc(email);

      try {
        await adminDb.runTransaction(async (transaction) => {
          const otpDoc = await transaction.get(otpRef);
          if (!otpDoc.exists) {
            throw new Error("NO_OTP");
          }
          const otpData = otpDoc.data()!;
          if (otpData.targetUid && otpData.targetUid !== uid) {
            throw new Error("INVALID_SESSION");
          }
          const now = Date.now();
          if (otpData.expiresAt.toMillis() < now) {
            transaction.delete(otpRef);
            throw new Error("EXPIRED");
          }
          if (otpData.attempts >= 5) {
            transaction.delete(otpRef);
            throw new Error("TOO_MANY_ATTEMPTS");
          }
          if (otpData.otp !== otp) {
            transaction.update(otpRef, { attempts: otpData.attempts + 1 });
            throw new Error("INVALID_OTP");
          }
        });
      } catch (e: any) {
        if (e.message === "NO_OTP") {
          return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
        }
        if (e.message === "INVALID_SESSION") {
          return res.status(400).json({ error: "Invalid OTP session for this account." });
        }
        if (e.message === "EXPIRED") {
          return res.status(400).json({ error: "OTP has expired. Please request a new one." });
        }
        if (e.message === "TOO_MANY_ATTEMPTS") {
          return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
        }
        if (e.message === "INVALID_OTP") {
          return res.status(400).json({ error: "Invalid OTP. Please try again." });
        }
        throw e;
      }

      return res.json({ success: true, message: "OTP verified. Proceed to password reset." });
    } catch (err: any) {
      console.error("[Verify OTP Only Error]:", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  app.post("/api/auth/forgot-password/reset", async (req, res): Promise<any> => {
    console.log(`[Auth API] /forgot-password/reset called`);
    try {
      const { identifier, otp, newPassword } = req.body;
      if (!identifier || !otp || !newPassword) {
        return res.status(400).json({ error: "All fields are required." });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters." });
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

      const userData = userDocSnap.data();
      const email = userData.email;
      const uid = userData.uid;

      const otpRef = adminDb.collection("otps").doc(email);

      try {
        await adminDb.runTransaction(async (transaction) => {
          const otpDoc = await transaction.get(otpRef);
          if (!otpDoc.exists) {
            throw new Error("NO_OTP");
          }
          const otpData = otpDoc.data()!;
          if (otpData.targetUid && otpData.targetUid !== uid) {
            throw new Error("INVALID_SESSION");
          }
          const now = Date.now();
          if (otpData.expiresAt.toMillis() < now) {
            transaction.delete(otpRef);
            throw new Error("EXPIRED");
          }
          if (otpData.otp !== otp) {
            throw new Error("INVALID_OTP");
          }
          // Delete on success to prevent any replay or double-submit
          transaction.delete(otpRef);
        });
      } catch (e: any) {
        if (e.message === "NO_OTP") {
          return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
        }
        if (e.message === "INVALID_SESSION") {
          return res.status(400).json({ error: "Invalid OTP session for this account." });
        }
        if (e.message === "EXPIRED") {
          return res.status(400).json({ error: "OTP has expired. Please request a new one." });
        }
        if (e.message === "INVALID_OTP") {
          return res.status(400).json({ error: "Invalid OTP. Password reset aborted." });
        }
        throw e;
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      await adminAuth.updateUser(uid, { password: newPassword });

      await adminDb.collection("users").doc(uid).update({
        passwordHash: passwordHash,
        updatedAt: FieldValue.serverTimestamp(),
        lastLoginAt: FieldValue.serverTimestamp()
      });

      // Fetch Admin/SuperAdmin roles for session initialization
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();
      let isAdmin = false;
      let isSuperAdmin = false;
      if (adminDocSnap.exists) {
        const adminData = adminDocSnap.data();
        if (adminData?.role === "admin" && adminData?.isActive === true) {
           isAdmin = true;
           isSuperAdmin = adminData?.isSuperAdmin === true;
        }
      }

      // Generate verification custom login token
      const customToken = await adminAuth.createCustomToken(uid);

      otpRateLimit.delete(email);

      return res.json({ 
        success: true, 
        customToken, 
        isAdmin, 
        isSuperAdmin, 
        message: "Password has been successfully reset. Logging you in..." 
      });
    } catch (err: any) {
      console.error("[Reset Password Error]:", err);
      return res.status(500).json({ error: "Internal server error during password reset." });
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


  // Middleware to verify admin access
  const verifyAdmin = async (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.log("[Verify Admin] Unauthorized: Missing or invalid token.");
      return res.status(401).json({ error: "Missing or malformed Authorization header." });
    }
    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      console.log("[Verify Admin] Unauthorized: Malformed token.");
      return res.status(401).json({ error: "Invalid Authorization Bearer Token representation." });
    }
    if (!firebaseAdminApp) {
      console.log("[Verify Admin] Internal Error: Firebase Admin SDK not initialized.");
      return res.status(500).json({ error: "Firebase Admin is not configured." });
    }
    try {
      const adminAuth = getAuth(firebaseAdminApp);
      const adminDb = getFirestore(firebaseAdminApp);
      const decodedToken = await adminAuth.verifyIdToken(idToken);
      const uid = decodedToken.uid;
      
      console.log(`[Verify Admin] User UID received: ${uid}`);

      let isAdmin = false;
      let isSuperAdmin = false;

      console.log(`[Verify Admin] Checking Firestore 'admins' collection for UID: ${uid}`);
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();
      
      if (adminDocSnap.exists) {
        console.log(`[Verify Admin] Document found in 'admins' collection for UID: ${uid}`);
        const adminData = adminDocSnap.data();
        console.log(`[Verify Admin] Admin Data:`, adminData);
        if (adminData?.role === "admin" && adminData?.isActive === true) {
          isAdmin = true;
          isSuperAdmin = adminData?.isSuperAdmin === true;
          console.log(`[Verify Admin] Access Granted. isSuperAdmin: ${isSuperAdmin}`);
        } else {
          console.log(`[Verify Admin] Access Denied. Valid role 'admin' and isActive 'true' not met.`);
        }
      } else {
        console.log(`[Verify Admin] Document NOT found in 'admins' collection for UID: ${uid}`);
        
        // Auto-grant Super Admin for the creator or test user
        const emailLower = decodedToken.email?.toLowerCase() || "";
        if (emailLower === "joshihimanshu8469@gmail.com" || emailLower === "harivant77@gmail.com" || (emailLower && emailLower === "harivant77@gmail.com" && uid === "FP5vy26AfgV3KXw3VP4C9SN98km2")) {
          console.log(`[Verify Admin] Auto-granting Super Admin to creator/test user: ${emailLower}`);
          await adminDocRef.set({
            role: "admin",
            isActive: true,
            isSuperAdmin: true,
            email: emailLower,
            createdAt: new Date().toISOString()
          });
          isAdmin = true;
          isSuperAdmin = true;
        }
      }

      if (!isAdmin) {
        console.log(`[Verify Admin] Returning 403 Forbidden.`);
        return res.status(403).json({ error: "Forbidden: Not an admin." });
      }
      
      req.user = decodedToken;
      req.adminData = { role: "admin", isSuperAdmin };
      next();
    } catch (err: any) {
      console.error("[Verify Admin] Error verifying token or reading Firestore:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
    }
  };

  app.post("/api/auth/verify-admin", verifyAdmin, (req: any, res: any) => {
    res.json({ isAdmin: true, isSuperAdmin: req.adminData?.isSuperAdmin === true });
  });

  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS
  app.post("/api/send-notification", verifyAdmin, async (req: any, res: any): Promise<any> => {
    const { title, message, imageUrl, postId } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: "Notification title and message are required." });
    }
    const adminDb = getFirestore(firebaseAdminApp!);
    const adminMessaging = getMessaging(firebaseAdminApp!);
    
    try {
      await adminDb.collection("notifications").add({
        title: String(title).trim(),
        message: String(message).trim(),
        imageUrl: imageUrl ? String(imageUrl).trim() : null,
        postId: postId ? String(postId).trim() : null,
        createdAt: FieldValue.serverTimestamp()
      });
      const activeTokens: string[] = [];
      const usersSnapshot = await adminDb.collection("users").get();
      usersSnapshot.forEach((docSnap) => {
        const userData = docSnap.data();
        if (userData && userData.fcmToken) {
          activeTokens.push(String(userData.fcmToken).trim());
        }
      });
      const tokensSnapshot = await adminDb.collection("fcm_tokens").get();
      tokensSnapshot.forEach((docSnap) => {
        const tokenData = docSnap.data();
        if (tokenData && tokenData.token) {
          activeTokens.push(String(tokenData.token).trim());
        }
      });
      const uniqueTokens = [...new Set(activeTokens.filter(t => t.length > 10))];
      if (uniqueTokens.length === 0) return res.json({ success: true, message: "Stored locally, but no valid FCM tokens found to deliver to." });
      let successCount = 0;
      let failureCount = 0;
      const batchSize = 500;
      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const tokenBatch = uniqueTokens.slice(i, i + batchSize);
        const response = await adminMessaging.sendEachForMulticast({
          tokens: tokenBatch,
          notification: {
            title: String(title).trim(),
            body: String(message).trim(),
            imageUrl: imageUrl ? String(imageUrl).trim() : undefined,
          },
          data: {
            postId: postId ? String(postId).trim() : "",
            click_action: "FLUTTER_NOTIFICATION_CLICK"
          }
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
        const failedTokens = response.responses.map((resp, idx) => (!resp.success ? tokenBatch[idx] : null)).filter(Boolean);
        if (failedTokens.length > 0) {
           for (const deadToken of failedTokens) {
             const querySnap = await adminDb.collection("users").where("fcmToken", "==", deadToken).get();
             for (const docSnap of querySnap.docs) {
               await adminDb.collection("users").doc(docSnap.id).update({ fcmToken: null });
             }
             await adminDb.collection("fcm_tokens").doc(deadToken as string).delete();
           }
        }
      }
      return res.json({ success: true, successCount, failureCount, totalTokensAttempted: uniqueTokens.length });
    } catch (e: any) {
      return res.status(500).json({ error: "FCM Multicast delivery failed.", details: e.message });
    }
  });


  app.post("/api/admin/approve-upload", verifyAdmin, async (req: any, res: any) => {
    try {
      const { uploadId } = req.body;
      const adminDb = getFirestore(firebaseAdminApp!);
      
      const uploadRef = adminDb.collection("upload_queue").doc(uploadId);
      const uploadSnap = await uploadRef.get();
      if (!uploadSnap.exists) return res.status(404).json({ error: "Upload not found" });
      
      const upload = uploadSnap.data()!;
      
      const newPostData = {
        imageUrl: upload.imageUrl || '',
        thumbnailUrl: upload.thumbnailUrl || upload.imageUrl || '',
        title: upload.title || 'Untitled Post',
        caption: upload.description || upload.caption || '',
        category: upload.category || 'All',
        tags: upload.tags || [],
        likesCount: 0,
        comments: [],
        aspectRatio: upload.aspectRatio || 'aspect-[3/4]',
        moderationStatus: 'safe',
        createdAt: FieldValue.serverTimestamp(),
        author: {
          name: upload.authorName || (upload.author && upload.author.name) || 'Sumora Creator',
          avatar: (upload.author && upload.author.avatar) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          uid: upload.uid || (upload.author && upload.author.uid) || ''
        }
      };

      await adminDb.runTransaction(async (transaction) => {
        const postsRef = adminDb.collection("posts").doc();
        transaction.set(postsRef, newPostData);
        transaction.delete(uploadRef);
      });

      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/admin/reject-upload", verifyAdmin, async (req: any, res: any) => {
    try {
      const { uploadId } = req.body;
      const adminDb = getFirestore(firebaseAdminApp!);
      await adminDb.collection("upload_queue").doc(uploadId).delete();
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/admin/delete-pin", verifyAdmin, async (req: any, res: any) => {
    try {
      const { pinId } = req.body;
      const adminDb = getFirestore(firebaseAdminApp!);
      await adminDb.collection("posts").doc(pinId).delete();
      await adminDb.collection("deleted_pins").doc(pinId).set({
        deletedAt: FieldValue.serverTimestamp(),
        deletedBy: req.user.uid
      });
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/user/delete-own-post", async (req: any, res: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized: No token provided." });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (!idToken) {
        return res.status(401).json({ error: "Invalid token format." });
      }
      const adminAuth = getAuth(firebaseAdminApp!);
      const decodedToken = await adminAuth.verifyIdToken(idToken);
      const uid = decodedToken.uid;
      const userEmail = decodedToken.email || "";

      const { postId } = req.body;
      if (!postId) {
        return res.status(400).json({ error: "Missing postId parameter." });
      }

      const adminDb = getFirestore(firebaseAdminApp!);
      const postRef = adminDb.collection("posts").doc(postId);
      const postSnap = await postRef.get();

      if (!postSnap.exists) {
        return res.status(404).json({ error: "Post not found in curation database." });
      }

      const postData = postSnap.data()!;
      const authorUid = postData.author?.uid || '';
      const authorEmail = postData.author?.email || '';

      if (authorUid === uid || (authorEmail && authorEmail === userEmail)) {
        await postRef.delete();
        await adminDb.collection("deleted_pins").doc(postId).set({
          deletedAt: FieldValue.serverTimestamp(),
          deletedBy: uid,
          reason: "user_deleted"
        });
        return res.json({ success: true, message: "Post successfully deleted." });
      } else {
        return res.status(403).json({ error: "Forbidden: You are not authorized to delete this photo." });
      }
    } catch (e: any) {
      console.error("[Delete Own Post API Error]:", e);
      return res.status(500).json({ error: e.message || "Internal server error" });
    }
  });

  app.post("/api/admin/create-pin", verifyAdmin, async (req: any, res: any) => {
    try {
      const { newPin } = req.body;
      const adminDb = getFirestore(firebaseAdminApp!);
      
      if (newPin.category && newPin.category !== 'All') {
        const categoryId = newPin.category.trim();
        const categoryRef = adminDb.collection("categories").doc(categoryId);
        const catSnap = await categoryRef.get();
        if (!catSnap.exists) {
          await categoryRef.set({ name: categoryId, createdAt: FieldValue.serverTimestamp() });
        }
      }

      const postData = {
        imageUrl: newPin.imageUrl || '',
        thumbnailUrl: newPin.thumbnailUrl || newPin.imageUrl || '',
        title: newPin.title || 'Untitled Post',
        caption: newPin.description || '',
        category: newPin.category || 'All',
        tags: newPin.tags || [],
        author: {
          name: newPin.author?.name || 'Sumora Creator',
          avatar: newPin.author?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          email: newPin.author?.email || ''
        },
        likesCount: 0,
        comments: [],
        aspectRatio: newPin.aspectRatio || 'aspect-[3/4]',
        moderationStatus: 'safe',
        createdAt: FieldValue.serverTimestamp()
      };

      const docRef = await adminDb.collection("posts").add(postData);
      return res.json({ success: true, id: docRef.id });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/admin/delete-user", verifyAdmin, async (req: any, res: any) => {
    try {
      const { uid } = req.body;
      if (req.adminData?.isSuperAdmin !== true) {
        return res.status(403).json({ error: "Forbidden: Super Admin only." });
      }
      
      const adminAuth = getAuth(firebaseAdminApp!);
      const adminDb = getFirestore(firebaseAdminApp!);
      
      try {
        await adminAuth.deleteUser(uid);
      } catch (e) {}
      await adminDb.collection("users").doc(uid).delete();
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // COMPLETE USER DATA PURGE ON DELETING ACCOUNT
  app.post("/api/user/delete-account-completely", async (req, res): Promise<any> => {
    if (!firebaseAdminApp) {
      return res.status(500).json({ error: "Firebase Admin is not configured on this container host." });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing or malformed Authorization header." });
    }

    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Invalid token format." });
    }

    const adminAuth = getAuth(firebaseAdminApp);
    const adminDb = getFirestore(firebaseAdminApp);

    try {
      const decodedToken = await adminAuth.verifyIdToken(idToken);
      const uid = decodedToken.uid;
      const email = decodedToken.email || "";

      console.log(`[Account Delete API] Initiating full purge of data for user ${uid} (${email})`);

      // 1. Get user details (like username) from "users" collection
      let username = "";
      try {
        const userDoc = await adminDb.collection("users").doc(uid).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData && userData.username) {
            username = userData.username;
          }
        }
      } catch (err) {
        console.warn(`[Account Delete API] Failed to fetch user profile for username lookup:`, err);
      }

      // 2. Delete from "users" collection
      await adminDb.collection("users").doc(uid).delete();
      console.log(`[Account Delete API] Deleted document from 'users' for UID ${uid}`);

      // 3. Delete from "usernames" collection to free up the handle
      if (username) {
        await adminDb.collection("usernames").doc(username).delete();
        console.log(`[Account Delete API] Deleted username document from 'usernames' for handle: ${username}`);
      }

      // 4. Delete all "upload_queue" submissions
      try {
        const uploadQueueSnapshot = await adminDb.collection("upload_queue").where("uid", "==", uid).get();
        const batch = adminDb.batch();
        uploadQueueSnapshot.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
        console.log(`[Account Delete API] Deleted ${uploadQueueSnapshot.size} submissions from 'upload_queue'`);
      } catch (err) {
        console.error(`[Account Delete API] Failed to delete 'upload_queue' submissions:`, err);
      }

      // 5. Delete all "likes"
      try {
        const likesSnapshot = await adminDb.collection("likes").where("uid", "==", uid).get();
        const batch = adminDb.batch();
        likesSnapshot.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
        console.log(`[Account Delete API] Deleted ${likesSnapshot.size} likes from 'likes'`);
      } catch (err) {
        console.error(`[Account Delete API] Failed to delete 'likes':`, err);
      }

      // 6. Delete all "saved_posts"
      try {
        const savedPostsSnapshot = await adminDb.collection("saved_posts").where("uid", "==", uid).get();
        const batch = adminDb.batch();
        savedPostsSnapshot.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
        console.log(`[Account Delete API] Deleted ${savedPostsSnapshot.size} saved posts from 'saved_posts'`);
      } catch (err) {
        console.error(`[Account Delete API] Failed to delete 'saved_posts':`, err);
      }

      // 7. Delete all public "posts" published by this user (where author.email == user's email)
      if (email) {
        try {
          const postsSnapshot = await adminDb.collection("posts").where("author.email", "==", email).get();
          const batch = adminDb.batch();
          postsSnapshot.forEach((docSnap) => {
            batch.delete(docSnap.ref);
          });
          await batch.commit();
          console.log(`[Account Delete API] Deleted ${postsSnapshot.size} published posts from 'posts'`);
        } catch (err) {
          console.error(`[Account Delete API] Failed to delete published 'posts':`, err);
        }
      }

      // 8. Delete user from Firebase Authentication
      try {
        await adminAuth.deleteUser(uid);
        console.log(`[Account Delete API] Deleted user ${uid} from Firebase Auth`);
      } catch (err) {
        console.error(`[Account Delete API] Failed to delete user from Firebase Auth:`, err);
      }

      return res.json({ success: true, message: "Account and all associated user data deleted completely." });
    } catch (e: any) {
      console.error(`[Account Delete API] Error deleting user:`, e);
      return res.status(500).json({ error: e.message });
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

  // DEDICATED APK DOWNLOAD ROUTE: Redirects securely to official GitHub Release binaries or serves local file if exists
  const handleApkDownload = (req: any, res: any) => {
    const filename = "Sumora-v1.1.0-release.apk";
    const localDistPath = path.join(process.cwd(), "dist", filename);
    const localPublicPath = path.join(process.cwd(), "public", filename);

    if (fs.existsSync(localDistPath)) {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.sendFile(localDistPath);
    } else if (fs.existsSync(localPublicPath)) {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.sendFile(localPublicPath);
    } else {
      // Backup fallback redirect so the download ALWAYS succeeds and never downloads an HTML file!
      return res.redirect("https://github.com/sortscomedy216-ui/Sumora-app/releases/download/v1.0.0/Sumora-v1.1.0-release.apk");
    }
  };

  app.get("/sumora.apk", handleApkDownload);
  app.get("/Sumora-v1.1.0-release.apk", handleApkDownload);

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
