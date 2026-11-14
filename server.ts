import dotenv from "dotenv";
dotenv.config({ override: true });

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
import { GoogleAuth } from "google-auth-library";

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

  // Allow trusted web/AI Studio/Render/Capacitor origins + native/server requests without Origin header
  const allowedOriginPatterns = [
    /^https:\/\/([a-z0-9-]+\.)*vedoworld\.in$/i,
    /^https:\/\/([a-z0-9-]+\.)+onrender\.com$/i,
    /^https:\/\/([a-z0-9-]+\.)+run\.app$/i,
    /^https?:\/\/localhost(:\d+)?$/i,
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/i,
    /^capacitor:\/\/localhost$/i,
    /^ionic:\/\/localhost$/i
  ];
  const configuredFrontendOrigin = stripUnicodeSafe(process.env.FRONTEND_URL || process.env.VITE_APP_URL);
  function stripUnicodeSafe(v: string | undefined): string {
    return v ? v.replace(/[^\x20-\x7E]/g, "").trim().replace(/\/$/, "") : "";
  }

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/$/, "");
      if (configuredFrontendOrigin && cleanOrigin === configuredFrontendOrigin) {
        return callback(null, true);
      }
      if (allowedOriginPatterns.some((rx) => rx.test(cleanOrigin))) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS policy"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"]
  }));

  // Reject disallowed CORS requests cleanly without stacktrace leakage
  app.use((err: any, req: any, res: any, next: any) => {
    if (err && String(err.message || "").includes("CORS policy")) {
      return res.status(403).json({ error: "Forbidden: Cross-origin request denied." });
    }
    return next(err);
  });

  // Disable powered by header for security
  app.disable("x-powered-by");

  // Secure HTTP headers middleware
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    }
    next();
  });
  
  // Request Logging (paths only, never secrets or bodies)
  app.use((req, res, next) => {
    console.log(`[Express] incoming request: ${req.method} ${req.path}`);
    next();
  });

  // Bounded sliding-window rate limiter factory (Render-safe memory footprint)
  const routeRateBuckets = new Map<string, number[]>();
  const createRateLimiter = (bucketName: string, maxRequests: number, windowMs: number, errorMessage: string) => {
    return (req: any, res: any, next: any) => {
      const now = Date.now();
      const clientIp = String(req.ip || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const key = `${bucketName}:${clientIp}`;
      const recent = (routeRateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
      if (recent.length >= maxRequests) {
        const oldest = recent[0] || now;
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({ error: errorMessage });
      }
      recent.push(now);
      routeRateBuckets.set(key, recent);
      return next();
    };
  };

  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of routeRateBuckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < 15 * 60 * 1000);
      if (fresh.length === 0) {
        routeRateBuckets.delete(key);
      } else {
        routeRateBuckets.set(key, fresh);
      }
    }
  }, 120000).unref();

  const isSafeHttpUrl = (val: any): boolean => {
    if (typeof val !== "string" || val.trim().length < 10 || val.trim().length > 2048) return false;
    try {
      const parsed = new URL(val.trim());
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  };

  const isSafeDocId = (val: any): boolean => {
    return typeof val === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(val.trim());
  };

  // Global parse middlewares bounded to 15mb to avoid OOM DoS on Render
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ limit: "15mb", extended: true }));

  // Strict Parameter Type Sanitization Middleware (Prevents prototype pollution and NoSQL Injection)
  app.use((req, res, next) => {
    if (req.body && typeof req.body === "object") {
      const keysToSanitize = [
        "email",
        "username",
        "password",
        "confirmPassword",
        "newPassword",
        "confirmNewPassword",
        "otp",
        "identifier",
        "token",
        "targetUid",
        "confirmText"
      ];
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
  // IDEMPOTENT FIRESTORE COLLECTIONS & RULES SYNCHRONIZER
  // Guarantees all 13 collections exist without overwriting or duplicating existing data
  // ==========================================
  const syncCollectionsAndRules = async () => {
    const results: any = {
      collectionsChecked: 13,
      rulesStatus: "pending",
      details: {}
    };

    if (!firebaseAdminApp) {
      console.warn("[Database Sync] Firebase Admin App is not initialized. Skipping automated sync.");
      return { error: "Firebase Admin is not configured." };
    }

    const adminDb = getFirestore(firebaseAdminApp);
    console.log("[Database Sync] Starting idempotent database collection and rules verification...");

    // 1. Categories
    const categoriesList = ["Fashion", "Wallpaper", "Photography", "Anime", "Nature", "Art", "Architecture", "Travel", "Technology", "Fitness", "Food"];
    const catStatus: any = { created: [], existing: [] };
    for (const cat of categoriesList) {
      const docRef = adminDb.collection("categories").doc(cat);
      const snap = await docRef.get();
      if (!snap.exists) {
        await docRef.set({ name: cat, createdAt: FieldValue.serverTimestamp(), active: true });
        catStatus.created.push(cat);
      } else {
        catStatus.existing.push(cat);
      }
    }
    results.details.categories = catStatus;

    // 2. Pages (Static system policies)
    const defaultPages: Record<string, { title: string; content: string }> = {
      "privacy-policy": {
        title: "Privacy Policy",
        content: "Sumora respects and protects your privacy. We store only essential profile data and never share private credentials with third parties."
      },
      "terms-of-service": {
        title: "Terms of Service",
        content: "Welcome to Sumora. By accessing or using our platform, you agree to comply with all community policies and intellectual property rights."
      },
      "community-guidelines": {
        title: "Community Guidelines",
        content: "Sumora is an inspiration community. Please upload safe, original, or properly attributed content. Inappropriate or abusive content will be removed."
      },
      "copyright": {
        title: "Copyright & DMCA",
        content: "Sumora respects the intellectual property rights of others. If you believe your copyrighted work has been infringed, please reach out via our contact channels."
      }
    };
    const pagesStatus: any = { created: [], existing: [] };
    for (const [pageId, pData] of Object.entries(defaultPages)) {
      const docRef = adminDb.collection("pages").doc(pageId);
      const snap = await docRef.get();
      if (!snap.exists) {
        await docRef.set({
          title: pData.title,
          content: pData.content,
          published: true,
          version: "1.0",
          lastUpdated: FieldValue.serverTimestamp()
        });
        pagesStatus.created.push(pageId);
      } else {
        pagesStatus.existing.push(pageId);
      }
    }
    results.details.pages = pagesStatus;

    // 3. Tags
    const defaultTags = ["trending", "wallpaper", "aesthetic", "nature", "photography"];
    const tagsStatus: any = { created: [], existing: [] };
    for (const tag of defaultTags) {
      const docRef = adminDb.collection("tags").doc(tag);
      const snap = await docRef.get();
      if (!snap.exists) {
        await docRef.set({ name: tag, count: 0, createdAt: FieldValue.serverTimestamp() });
        tagsStatus.created.push(tag);
      } else {
        tagsStatus.existing.push(tag);
      }
    }
    results.details.tags = tagsStatus;

    // 4. Notifications
    const notifRef = adminDb.collection("notifications").doc("welcome");
    const notifSnap = await notifRef.get();
    if (!notifSnap.exists) {
      await notifRef.set({
        title: "Welcome to Sumora",
        body: "Discover, curate, and share high quality visual pins on Sumora.",
        type: "announcement",
        createdAt: FieldValue.serverTimestamp()
      });
      results.details.notifications = { welcomeCreated: true };
    } else {
      results.details.notifications = { welcomeCreated: false, status: "Already present" };
    }

    // 5. Admins (Ensure ONLY designated admin email harivant77@gmail.com holds active admin privileges)
    const adminRef = adminDb.collection("admins").doc("system_admin");
    const adminSnap = await adminRef.get();
    if (!adminSnap.exists) {
      await adminRef.set({
        role: "admin",
        isActive: false,
        createdAt: FieldValue.serverTimestamp(),
        note: "System administrator anchor document"
      });
      results.details.admins = { systemAdminCreated: true };
    } else {
      results.details.admins = { systemAdminCreated: false, status: "Already present" };
    }

    // Revoke any non-designated admin documents so all other users stay strictly normal users
    const allAdminDocs = await adminDb.collection("admins").get();
    for (const d of allAdminDocs.docs) {
      if (d.id === "system_admin") continue;
      const dEmail = String(d.data()?.email || "").toLowerCase().trim();
      if (dEmail !== "harivant77@gmail.com") {
        await d.ref.delete().catch(() => {});
      }
    }

    // 6. Usernames
    const reservedUsernames = ["admin", "sumora", "support"];
    const userNamesStatus: any = { reserved: [], existing: [] };
    for (const u of reservedUsernames) {
      const uRef = adminDb.collection("usernames").doc(u);
      const uSnap = await uRef.get();
      if (!uSnap.exists) {
        await uRef.set({ uid: "system", claimedAt: FieldValue.serverTimestamp(), reserved: true });
        userNamesStatus.reserved.push(u);
      } else {
        userNamesStatus.existing.push(u);
      }
    }
    results.details.usernames = userNamesStatus;

    // 7. Posts
    const postsCheck = await adminDb.collection("posts").limit(1).get();
    if (postsCheck.empty) {
      const welcomePostRef = adminDb.collection("posts").doc("welcome_pin");
      await welcomePostRef.set({
        id: "welcome_pin",
        title: "Welcome to Sumora",
        caption: "Explore stunning photography, wallpapers, and aesthetic inspiration.",
        category: "Wallpaper",
        imageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80",
        aspectRatio: "1:1",
        likesCount: 0,
        comments: [],
        author: {
          uid: "system",
          username: "sumora",
          displayName: "Sumora Official",
          photoURL: ""
        },
        moderationStatus: "safe",
        createdAt: FieldValue.serverTimestamp()
      });
      results.details.posts = { welcomePinCreated: true };
    } else {
      results.details.posts = { count: postsCheck.size, status: "Existing posts preserved" };
    }

    // 8-13. Readiness & Metadata documents for remaining collections
    const structuralCollections = [
      { name: "users", doc: "_schema", data: { description: "Sumora user accounts registry", createdAt: FieldValue.serverTimestamp() } },
      { name: "otps", doc: "_schema", data: { description: "Secure temporary OTP records", createdAt: FieldValue.serverTimestamp() } },
      { name: "likes", doc: "_schema", data: { description: "User pin likes mapping index", createdAt: FieldValue.serverTimestamp() } },
      { name: "saved_posts", doc: "_schema", data: { description: "User saved pins board mapping", createdAt: FieldValue.serverTimestamp() } },
      { name: "fcm_tokens", doc: "_schema", data: { description: "Active device FCM tokens registry", createdAt: FieldValue.serverTimestamp() } },
      { name: "deleted_pins", doc: "_schema", data: { description: "Tombstone records for deleted pins", createdAt: FieldValue.serverTimestamp() } }
    ];

    for (const item of structuralCollections) {
      const colRef = adminDb.collection(item.name).doc(item.doc);
      const snap = await colRef.get();
      if (!snap.exists) {
        await colRef.set(item.data);
        results.details[item.name] = { initialized: true };
      } else {
        results.details[item.name] = { initialized: false, status: "Already present" };
      }
    }

    // 14. Rules Sync (Firestore Security Rules deployment check)
    const saKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (saKey) {
      try {
        const sa = JSON.parse(saKey.trim());
        const auth = new GoogleAuth({
          credentials: sa,
          scopes: ["https://www.googleapis.com/auth/cloud-platform", "https://www.googleapis.com/auth/firebase"]
        });
        const client = await auth.getClient();
        const tokenRes = await client.getAccessToken();
        const accessToken = tokenRes.token;
        const projectId = sa.project_id || process.env.VITE_FIREBASE_PROJECT_ID || "vedo-6afb8";

        const rulesPath = path.resolve(process.cwd(), "firestore.rules");
        const rulesContent = fs.readFileSync(rulesPath, "utf8");

        let rulesNeedDeploy = true;
        try {
          const releaseRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}/releases/cloud.firestore`, {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (releaseRes.ok) {
            const relData: any = await releaseRes.json();
            if (relData.rulesetName) {
              const rulesetRes = await fetch(`https://firebaserules.googleapis.com/v1/${relData.rulesetName}`, {
                headers: { Authorization: `Bearer ${accessToken}` }
              });
              if (rulesetRes.ok) {
                const rsData: any = await rulesetRes.json();
                if (rsData.source?.files?.[0]?.content?.trim() === rulesContent.trim()) {
                  rulesNeedDeploy = false;
                  results.rulesStatus = "Rules already deployed & identical in Firebase Cloud (skipped deploy)";
                  console.log("[Rules Sync] Current cloud rules match local firestore.rules exactly. No redeployment needed.");
                }
              }
            }
          }
        } catch (checkErr) {
          // Proceed to deploy attempt
        }

        if (rulesNeedDeploy) {
          console.log(`[Rules Sync] Creating new ruleset for project: ${projectId}...`);
          const createRulesetRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}/rulesets`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              source: {
                files: [{ name: "firestore.rules", content: rulesContent }]
              }
            })
          });

          if (createRulesetRes.ok) {
            const newRs: any = await createRulesetRes.json();
            const patchReleaseRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}/releases/cloud.firestore`, {
              method: "PATCH",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                release: {
                  name: `projects/${projectId}/releases/cloud.firestore`,
                  rulesetName: newRs.name
                }
              })
            });

            if (patchReleaseRes.ok) {
              results.rulesStatus = `Rules successfully deployed and released to Firebase Cloud (${newRs.name})!`;
              console.log("[Rules Sync] Rules deployed successfully!");
            } else {
              results.rulesStatus = `Ruleset created (${newRs.name}), release update status: ${patchReleaseRes.status}`;
            }
          } else {
            const errData = await createRulesetRes.text();
            results.rulesStatus = `Ruleset creation notice (${createRulesetRes.status}): ${errData.slice(0, 150)}`;
          }
        }
      } catch (rErr: any) {
        results.rulesStatus = `Rules verification notice: ${rErr?.message || rErr}`;
      }
    } else {
      results.rulesStatus = "FIREBASE_SERVICE_ACCOUNT_KEY not present; skipped cloud rules deploy.";
    }

    console.log("[Database Sync] Idempotent sync completed successfully.");
    return results;
  };

  // Endpoint to run or verify sync manually (Admin-only)
  app.post("/api/admin/sync-database-and-rules", (req, res, next) => verifyAdmin(req, res, next), async (req, res): Promise<any> => {
    try {
      const syncResult = await syncCollectionsAndRules();
      return res.json(syncResult);
    } catch (err: any) {
      console.error("[Database Sync API Error]:", err);
      return res.status(500).json({ error: err?.message || String(err) });
    }
  });

  // Automatically trigger sync on startup in background
  syncCollectionsAndRules().catch(err => {
    console.warn("[Startup Database Sync Notice]:", err?.message || err);
  });

  // ==========================================
  // REAL-TIME MEMORY CACHE FOR PAGES (REDUCES FIRESTORE READ OPERATIONS)
  // ==========================================
  const pagesCache = new Map<string, any>();

  const initPagesCache = () => {
    if (!firebaseAdminApp) {
      console.warn("[Pages Cache] Firebase Admin is not configured; skipping pages listener.");
      return;
    }
    try {
      const adminDb = getFirestore(firebaseAdminApp);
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
  app.get("/api/pages", createRateLimiter("pages_list", 120, 60000, "Too many page requests. Please try again shortly."), (req, res) => {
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
  app.get("/api/pages/:id", createRateLimiter("pages_item", 120, 60000, "Too many page requests. Please try again shortly."), (req, res) => {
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
    if (!firebaseAdminApp) {
      console.warn("[Posts Cache] Firebase Admin is not configured; skipping posts listener.");
      return;
    }
    try {
      const adminDb = getFirestore(firebaseAdminApp);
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
  app.post("/api/user-interest", createRateLimiter("user_interest", 120, 60000, "Too many feed requests. Please wait a moment."), (req, res) => {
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
  // BREVO EMAIL OTP & SECURE AUTHENTICATION SYSTEM
  // ==========================================

  const otpRateLimit = new Map<string, number>();
  const otpIpTimestamps = new Map<string, number[]>();
  const loginIpTimestamps = new Map<string, number[]>();
  const failedLoginAttempts = new Map<string, { count: number; lockoutUntil: number }>();

  setInterval(() => {
    const now = Date.now();
    for (const [k, ts] of otpRateLimit.entries()) {
      if (now - ts > 5 * 60 * 1000) otpRateLimit.delete(k);
    }
    for (const [k, arr] of otpIpTimestamps.entries()) {
      const fresh = arr.filter((ts) => now - ts < 5 * 60 * 1000);
      if (fresh.length === 0) otpIpTimestamps.delete(k);
      else otpIpTimestamps.set(k, fresh);
    }
    for (const [k, arr] of loginIpTimestamps.entries()) {
      const fresh = arr.filter((ts) => now - ts < 5 * 60 * 1000);
      if (fresh.length === 0) loginIpTimestamps.delete(k);
      else loginIpTimestamps.set(k, fresh);
    }
    for (const [k, data] of failedLoginAttempts.entries()) {
      if (data.lockoutUntil > 0 && data.lockoutUntil < now) {
        failedLoginAttempts.delete(k);
      }
    }
  }, 180000).unref();

  let dailyOtpCount = 0;
  let lastOtpResetDate = new Date().toDateString();

  const COMMON_WEAK_PASSWORDS = new Set([
    "password", "password1", "password123", "12345678", "123456789", "1234567890",
    "qwerty123", "qwertyui", "abc12345", "welcome1", "welcome123", "admin123",
    "sumora123", "iloveyou", "letmein1", "football1", "monkey123", "aaaaaaaa"
  ]);

  const validateStrongPassword = (password: string): { valid: boolean; error?: string } => {
    if (typeof password !== "string" || password.length < 8) {
      return { valid: false, error: "Password must be at least 8 characters long." };
    }
    if (password.length > 128) {
      return { valid: false, error: "Password must not exceed 128 characters." };
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      return { valid: false, error: "Weak password rejected: include both letters and numbers (min 8 chars)." };
    }
    if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
      return { valid: false, error: "This password is too common. Please choose a stronger password." };
    }
    return { valid: true };
  };

  const stripUnicode = (str: string | undefined) => {
    if (!str) return "";
    return str.replace(/[^\x20-\x7E]/g, "").trim();
  };

  const findUserDoc = async (adminDb: FirebaseFirestore.Firestore, identifier: string, emailOnly = false) => {
    let clean = String(identifier || "").trim();
    if (!emailOnly && clean.startsWith("@") && !clean.slice(1).includes("@")) {
      clean = clean.slice(1).trim();
    }
    const lower = clean.toLowerCase();
    if (!lower) return null;

    if (emailOnly || clean.includes("@")) {
      const byLower = await adminDb.collection("users").where("emailLowercase", "==", lower).limit(1).get();
      if (!byLower.empty) return byLower.docs[0];
      const byExactLower = await adminDb.collection("users").where("email", "==", lower).limit(1).get();
      if (!byExactLower.empty) return byExactLower.docs[0];
      if (clean !== lower) {
        const byRaw = await adminDb.collection("users").where("email", "==", clean).limit(1).get();
        if (!byRaw.empty) return byRaw.docs[0];
      }
      return null;
    }

    const byUsernameLower = await adminDb.collection("users").where("usernameLowercase", "==", lower).limit(1).get();
    if (!byUsernameLower.empty) return byUsernameLower.docs[0];
    const byUsername = await adminDb.collection("users").where("username", "==", lower).limit(1).get();
    if (!byUsername.empty) return byUsername.docs[0];
    if (clean !== lower) {
      const byRawUsername = await adminDb.collection("users").where("username", "==", clean).limit(1).get();
      if (!byRawUsername.empty) return byRawUsername.docs[0];
    }
    return null;
  };

  const isEmailAlreadyRegistered = async (
    adminDb: FirebaseFirestore.Firestore,
    adminAuth: ReturnType<typeof getAuth>,
    cleanEmail: string
  ): Promise<boolean> => {
    const [byLower, byExact] = await Promise.all([
      adminDb.collection("users").where("emailLowercase", "==", cleanEmail).limit(1).get(),
      adminDb.collection("users").where("email", "==", cleanEmail).limit(1).get()
    ]);
    if (!byLower.empty || !byExact.empty) return true;

    try {
      await adminAuth.getUserByEmail(cleanEmail);
      return true;
    } catch (e: any) {
      if (e.code !== "auth/user-not-found") {
        throw e;
      }
    }
    return false;
  };

  const RESERVED_USERNAMES = new Set(["admin", "sumora", "support", "root", "system", "administrator", "moderator"]);

  const isUsernameTaken = async (adminDb: FirebaseFirestore.Firestore, cleanUsername: string): Promise<boolean> => {
    if (RESERVED_USERNAMES.has(cleanUsername)) return true;
    const [docSnap, byLower, byExact] = await Promise.all([
      adminDb.collection("usernames").doc(cleanUsername).get(),
      adminDb.collection("users").where("usernameLowercase", "==", cleanUsername).limit(1).get(),
      adminDb.collection("users").where("username", "==", cleanUsername).limit(1).get()
    ]);
    return docSnap.exists || !byLower.empty || !byExact.empty;
  };

  app.post("/api/auth/check-username", createRateLimiter("check_username", 45, 60000, "Too many username checks. Please wait a minute."), async (req, res): Promise<any> => {
    try {
      const { username } = req.body;
      const cleanUsername = String(username || "").toLowerCase().trim();
      if (!cleanUsername || !/^[a-z0-9_.]{3,20}$/.test(cleanUsername)) {
        return res.json({ available: false, error: "Username must be 3-20 characters (a-z, 0-9, _, .)" });
      }

      const { isSafeWord } = await import("./src/lib/moderation.js");
      if (!isSafeWord(cleanUsername)) {
        return res.json({ available: false, error: "This username is unavailable." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase not configured" });
      }
      const adminDb = getFirestore(firebaseAdminApp);
      const taken = await isUsernameTaken(adminDb, cleanUsername);
      return res.json({ available: !taken });
    } catch (e) {
      console.error("[Auth API] /check-username Error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/request-otp", async (req, res): Promise<any> => {
    try {
      const { email, isSignup, username, password, confirmPassword } = req.body;
      const cleanEmail = String(email || "").toLowerCase().trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: "Invalid email address provided." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      if (isSignup) {
        if (!username || !password || !confirmPassword) {
          return res.status(400).json({ error: "Username, email, password, and confirm password are required." });
        }

        const cleanUsername = String(username).toLowerCase().trim();
        if (!/^[a-z0-9_.]{3,20}$/.test(cleanUsername)) {
          return res.status(400).json({ error: "Username must be 3-20 characters (a-z, 0-9, _, .)" });
        }

        const { isSafeWord } = await import("./src/lib/moderation.js");
        if (!isSafeWord(cleanUsername)) {
          return res.status(400).json({ error: "USERNAME_TAKEN", message: "This username is unavailable." });
        }

        if (password !== confirmPassword) {
          return res.status(400).json({ error: "Password and confirm password do not match." });
        }

        const pwCheck = validateStrongPassword(password);
        if (!pwCheck.valid) {
          return res.status(400).json({ error: pwCheck.error });
        }

        if (await isEmailAlreadyRegistered(adminDb, adminAuth, cleanEmail)) {
          return res.status(400).json({ error: "ALREADY_REGISTERED", message: "You already have an account! Please sign in from here." });
        }

        if (await isUsernameTaken(adminDb, cleanUsername)) {
          return res.status(400).json({ error: "USERNAME_TAKEN", message: "This username is already taken. Please choose another username." });
        }
      }

      const currentDate = new Date().toDateString();
      if (currentDate !== lastOtpResetDate) {
        dailyOtpCount = 0;
        lastOtpResetDate = currentDate;
      }
      if (dailyOtpCount >= 300) {
        return res.status(429).json({ error: "Daily OTP limit reached. Please try again later." });
      }

      const now = Date.now();
      const ip = String(req.ip || req.headers["x-forwarded-for"] || "unknown");
      const recentOtpReqs = (otpIpTimestamps.get("otp_" + ip) || []).filter(ts => now - ts < 60000);
      if (recentOtpReqs.length >= 15) {
        return res.status(429).json({ error: "Too many OTP requests from this connection. Please wait a minute and try again." });
      }
      recentOtpReqs.push(now);
      otpIpTimestamps.set("otp_" + ip, recentOtpReqs);

      const lastRequest = otpRateLimit.get(cleanEmail);
      if (lastRequest && now - lastRequest < 60000) {
        const waitSec = Math.ceil((60000 - (now - lastRequest)) / 1000);
        return res.status(429).json({ error: `Please wait ${waitSec} seconds before requesting another OTP.` });
      }
      otpRateLimit.set(cleanEmail, now);

      const otp = crypto.randomInt(100000, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1000);

      await adminDb.collection("otps").doc(cleanEmail).set({
        otp,
        expiresAt,
        attempts: 0,
        purpose: isSignup ? "signup_verify" : "generic",
        createdAt: FieldValue.serverTimestamp()
      });

      const brevoApiKey = stripUnicode(process.env.BREVO_API_KEY);
      const fromEmail = stripUnicode(process.env.FROM_EMAIL);
      const fromName = stripUnicode(process.env.FROM_NAME) || "Sumora";
      const subject = "Your Sumora Verification Code";
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2>Welcome to Sumora</h2>
          <p>Your email verification code is:</p>
          <h1 style="font-size: 36px; letter-spacing: 4px; color: #7c3aed; background: #f5f3ff; padding: 15px; text-align: center; border-radius: 8px;">${otp}</h1>
          <p>This code is valid for 10 minutes and can only be used once.</p>
          <p>If you did not request this code, please ignore this email.</p>
        </div>
      `;

      if (!brevoApiKey || !fromEmail) {
        otpRateLimit.delete(cleanEmail);
        return res.status(503).json({ error: "Email delivery service is not configured." });
      }

      dailyOtpCount++;
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": brevoApiKey
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: cleanEmail }],
          subject,
          htmlContent
        })
      });

      if (!emailResponse.ok) {
        const errData = await emailResponse.text();
        console.error(`[Brevo API Error] Status: ${emailResponse.status}`);
        otpRateLimit.delete(cleanEmail);

        if (process.env.NODE_ENV !== "production" && (emailResponse.status === 401 || emailResponse.status === 403)) {
          return res.json({
            success: true,
            message: "Brevo authentication restriction in preview.",
            devOtp: otp,
            isDev: true
          });
        }

        return res.status(502).json({ error: "Failed to send verification OTP email.", status: emailResponse.status, details: process.env.NODE_ENV !== "production" ? errData : undefined });
      }

      console.log(`[Auth API] Verification OTP dispatched to ${cleanEmail}`);
      return res.json({ success: true, message: "OTP sent successfully to your email." });
    } catch (err: any) {
      console.error("[OTP Request Error]:", err?.message);
      return res.status(500).json({ error: "Unable to send OTP at the moment. Please try again." });
    }
  });

  app.post("/api/auth/verify-otp", createRateLimiter("verify_otp", 15, 60000, "Too many OTP verification attempts. Please wait a minute."), async (req, res): Promise<any> => {
    try {
      const { email, otp, isSignup, username, password, confirmPassword } = req.body;
      const cleanEmail = String(email || "").toLowerCase().trim();
      const cleanOtp = String(otp || "").trim();

      if (!cleanEmail || !cleanOtp) {
        return res.status(400).json({ error: "Email and OTP are required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      if (isSignup) {
        const cleanUsername = String(username || "").toLowerCase().trim();
        if (!cleanUsername || !password) {
          return res.status(400).json({ error: "Username and password are required for signup." });
        }
        if (confirmPassword !== undefined && password !== confirmPassword) {
          return res.status(400).json({ error: "Password and confirm password do not match." });
        }
        if (!/^[a-z0-9_.]{3,20}$/.test(cleanUsername)) {
          return res.status(400).json({ error: "Username must be 3-20 characters (a-z, 0-9, _, .)" });
        }
        const { isSafeWord } = await import("./src/lib/moderation.js");
        if (!isSafeWord(cleanUsername)) {
          return res.status(400).json({ error: "This username is unavailable." });
        }
        const pwCheck = validateStrongPassword(password);
        if (!pwCheck.valid) {
          return res.status(400).json({ error: pwCheck.error });
        }
      } else {
        return res.status(400).json({ error: "Invalid flow." });
      }

      const otpRef = adminDb.collection("otps").doc(cleanEmail);
      const otpOutcome = await adminDb.runTransaction(async (transaction) => {
        const otpDoc = await transaction.get(otpRef);
        if (!otpDoc.exists) {
          return { status: "NO_OTP" as const };
        }
        const otpData = otpDoc.data()!;
        const now = Date.now();
        if (otpData.expiresAt.toMillis() < now) {
          transaction.delete(otpRef);
          return { status: "EXPIRED" as const };
        }
        if ((otpData.attempts || 0) >= 5) {
          transaction.delete(otpRef);
          return { status: "TOO_MANY_ATTEMPTS" as const };
        }
        if (otpData.otp !== cleanOtp) {
          const nextAttempts = (otpData.attempts || 0) + 1;
          if (nextAttempts >= 5) {
            transaction.delete(otpRef);
            return { status: "TOO_MANY_ATTEMPTS" as const };
          }
          transaction.update(otpRef, { attempts: nextAttempts });
          return { status: "INVALID_OTP" as const, remaining: 5 - nextAttempts };
        }
        transaction.delete(otpRef);
        return { status: "OK" as const };
      });

      if (otpOutcome.status === "NO_OTP") {
        return res.status(400).json({ error: "No pending OTP found for this email. Please request a new one." });
      }
      if (otpOutcome.status === "EXPIRED") {
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }
      if (otpOutcome.status === "TOO_MANY_ATTEMPTS") {
        return res.status(429).json({ error: "Too many failed OTP attempts. Please request a new OTP." });
      }
      if (otpOutcome.status === "INVALID_OTP") {
        return res.status(400).json({ error: `Invalid OTP. ${otpOutcome.remaining} attempt(s) remaining.` });
      }

      const cleanUsername = String(username).toLowerCase().trim();

      if (await isEmailAlreadyRegistered(adminDb, adminAuth, cleanEmail)) {
        return res.status(400).json({ error: "This email is already registered. Please log in instead." });
      }

      if (await isUsernameTaken(adminDb, cleanUsername)) {
        return res.status(400).json({ error: "Username already taken. Please choose another username." });
      }

      const newUser = await adminAuth.createUser({
        email: cleanEmail,
        password,
        emailVerified: true,
        displayName: cleanUsername
      });
      const uid = newUser.uid;

      try {
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const usernameRef = adminDb.collection("usernames").doc(cleanUsername);
        const userRef = adminDb.collection("users").doc(uid);

        const txnResult = await adminDb.runTransaction(async (t) => {
          const usernameDoc = await t.get(usernameRef);
          if (usernameDoc.exists) {
            return { ok: false, reason: "USERNAME_TAKEN" };
          }

          t.set(usernameRef, {
            uid,
            username: cleanUsername,
            claimedAt: FieldValue.serverTimestamp(),
            permanentlyReserved: true,
            status: "active"
          });
          t.set(userRef, {
            uid,
            username: cleanUsername,
            usernameLowercase: cleanUsername,
            email: cleanEmail,
            emailLowercase: cleanEmail,
            passwordHash,
            emailVerified: true,
            displayName: cleanUsername,
            photoURL: "",
            bio: "",
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            lastLoginAt: FieldValue.serverTimestamp(),
            passwordUpdatedAt: FieldValue.serverTimestamp(),
            accountStatus: "active",
            hasSetCustomUsername: true,
            fcmToken: null,
            fcmTokenUpdatedAt: null,
            loginProvider: "password",
            appVersion: req.body.appVersion || "unknown",
            platform: req.body.platform || "web"
          });
          return { ok: true };
        });

        if (!txnResult.ok) {
          await adminAuth.deleteUser(uid);
          return res.status(400).json({ error: "Username already taken." });
        }
      } catch (txnErr: any) {
        await adminAuth.deleteUser(uid).catch(() => {});
        throw txnErr;
      }

      const customToken = await adminAuth.createCustomToken(uid);
      otpRateLimit.delete(cleanEmail);
      return res.json({ success: true, customToken, uid, username: cleanUsername });
    } catch (err: any) {
      console.error("[OTP Verify Error]:", err?.message);
      return res.status(500).json({ error: "Internal server error while verifying OTP." });
    }
  });

  app.post("/api/auth/login", async (req, res): Promise<any> => {
    try {
      const { identifier, password } = req.body;
      const cleanIdentifier = String(identifier || "").trim();
      if (!cleanIdentifier || !password) {
        return res.status(400).json({ error: "Email/Username and password are required." });
      }

      const loginKey = cleanIdentifier.toLowerCase();
      const ip = String(req.ip || req.headers["x-forwarded-for"] || "unknown");

      // Account Lockout check (5 consecutive failed attempts -> 15-minute lock)
      const failedData = failedLoginAttempts.get(loginKey);
      if (failedData && failedData.lockoutUntil > Date.now()) {
        const remainingMinutes = Math.ceil((failedData.lockoutUntil - Date.now()) / 60000);
        return res.status(429).json({
          error: `Too many failed login attempts. Please try again after ${remainingMinutes} minute(s).`
        });
      }

      // Sliding window IP rate limit (max 30 requests per 60 seconds)
      const now = Date.now();
      const recentIpReqs = (loginIpTimestamps.get(ip) || []).filter(ts => now - ts < 60000);
      if (recentIpReqs.length >= 30) {
        return res.status(429).json({ error: "Too many login requests. Please wait a minute and try again." });
      }
      recentIpReqs.push(now);
      loginIpTimestamps.set(ip, recentIpReqs);

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      const incrementFailedAttempts = () => {
        const currentFailed = failedLoginAttempts.get(loginKey) || { count: 0, lockoutUntil: 0 };
        const newCount = currentFailed.count + 1;
        let lockoutUntil = 0;
        if (newCount >= 5) {
          lockoutUntil = Date.now() + 15 * 60 * 1000;
        }
        failedLoginAttempts.set(loginKey, { count: newCount, lockoutUntil });
        return { count: newCount, locked: newCount >= 5 };
      };

      const userDocSnap = await findUserDoc(adminDb, cleanIdentifier, false);
      if (!userDocSnap) {
        const resFail = incrementFailedAttempts();
        if (resFail.locked) {
          return res.status(429).json({ error: "Too many failed login attempts. Locked for 15 minutes." });
        }
        return res.status(401).json({ error: "Invalid username/email or password." });
      }

      const userData = userDocSnap.data();
      const uid = userData.uid;

      if (userData.accountStatus === "deleted") {
        return res.status(403).json({ error: "This account has been deleted." });
      }
      if (userData.accountStatus === "deactivated") {
        return res.status(403).json({ error: "This account has been deactivated." });
      }
      if (userData.emailVerified === false) {
        return res.status(403).json({ error: "Please verify your email address before logging in." });
      }

      if (!userData.passwordHash) {
        const resFail = incrementFailedAttempts();
        if (resFail.locked) {
          return res.status(429).json({ error: "Too many failed login attempts. Locked for 15 minutes." });
        }
        return res.status(401).json({ error: "Invalid username/email or password." });
      }

      const isMatch = await bcrypt.compare(password, userData.passwordHash);
      if (!isMatch) {
        const resFail = incrementFailedAttempts();
        if (resFail.locked) {
          return res.status(429).json({ error: "Too many failed login attempts. Locked for 15 minutes." });
        }
        return res.status(401).json({ error: "Invalid username/email or password." });
      }

      failedLoginAttempts.delete(loginKey);

      // Strict Admin check (ONLY harivant77@gmail.com can hold Admin privileges)
      const DESIGNATED_ADMIN_EMAIL = "harivant77@gmail.com";
      const emailLower = String(userData?.email || "").toLowerCase().trim();
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();
      let isAdmin = false;
      let isSuperAdmin = false;

      if (emailLower === DESIGNATED_ADMIN_EMAIL && userData?.emailVerified !== false) {
        if (!adminDocSnap.exists || adminDocSnap.data()?.isActive !== true || adminDocSnap.data()?.role !== "admin") {
          await adminDocRef.set({
            role: "admin",
            isActive: true,
            isSuperAdmin: true,
            email: DESIGNATED_ADMIN_EMAIL,
            updatedAt: FieldValue.serverTimestamp(),
            createdAt: adminDocSnap.exists ? (adminDocSnap.data()?.createdAt || new Date().toISOString()) : new Date().toISOString()
          }, { merge: true });
        }
        isAdmin = true;
        isSuperAdmin = true;
      } else if (adminDocSnap.exists) {
        // Demote any non-designated user back to normal user
        await adminDocRef.delete().catch(() => {});
      }

      const updateFields: Record<string, any> = {
        lastLoginAt: FieldValue.serverTimestamp(),
        accountStatus: userData.accountStatus || "active"
      };
      if (!userData.usernameLowercase && userData.username) {
        updateFields.usernameLowercase = String(userData.username).toLowerCase().trim();
      }
      if (!userData.emailLowercase && userData.email) {
        updateFields.emailLowercase = String(userData.email).toLowerCase().trim();
      }

      await adminDb.collection("users").doc(uid).update(updateFields);

      const customToken = await adminAuth.createCustomToken(uid);
      return res.json({ success: true, customToken, isAdmin, isSuperAdmin });
    } catch (err: any) {
      console.error("[Login Error]:", err?.message);
      return res.status(500).json({ error: "Internal server error during login." });
    }
  });

  app.post("/api/auth/verify-session", createRateLimiter("verify_session", 60, 60000, "Too many session verification requests."), async (req, res): Promise<any> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized: Missing token." });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (!idToken || !firebaseAdminApp) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const adminAuth = getAuth(firebaseAdminApp);
      const adminDb = getFirestore(firebaseAdminApp);

      let decodedToken;
      try {
        decodedToken = await adminAuth.verifyIdToken(idToken, true);
      } catch {
        return res.status(401).json({ error: "Session expired or revoked." });
      }

      const uid = decodedToken.uid;
      const userSnap = await adminDb.collection("users").doc(uid).get();
      if (!userSnap.exists) {
        return res.status(401).json({ error: "Account not found." });
      }

      const userData = userSnap.data()!;
      if (userData.accountStatus === "deleted" || userData.accountStatus === "deactivated") {
        return res.status(403).json({ error: "Account is inactive." });
      }

      const emailVerified = userData.emailVerified === true || decodedToken.email_verified === true;
      if (!emailVerified) {
        return res.status(403).json({ error: "Email verification required." });
      }

      const DESIGNATED_ADMIN_EMAIL = "harivant77@gmail.com";
      const emailLower = String(decodedToken.email || userData.email || "").toLowerCase().trim();
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();

      let isAdmin = false;
      let isSuperAdmin = false;
      if (emailLower === DESIGNATED_ADMIN_EMAIL && decodedToken.email_verified === true) {
        if (!adminDocSnap.exists || adminDocSnap.data()?.isActive !== true || adminDocSnap.data()?.role !== "admin") {
          await adminDocRef.set({
            role: "admin",
            isActive: true,
            isSuperAdmin: true,
            email: DESIGNATED_ADMIN_EMAIL,
            updatedAt: FieldValue.serverTimestamp(),
            createdAt: adminDocSnap.exists ? (adminDocSnap.data()?.createdAt || new Date().toISOString()) : new Date().toISOString()
          }, { merge: true });
        }
        isAdmin = true;
        isSuperAdmin = true;
      } else if (adminDocSnap.exists) {
        await adminDocRef.delete().catch(() => {});
      }

      return res.json({
        success: true,
        uid,
        email: emailLower,
        username: userData.username || "",
        displayName: userData.displayName || userData.username || "",
        photoURL: userData.photoURL || "",
        isAdmin,
        isSuperAdmin
      });
    } catch (err: any) {
      console.error("[Verify Session Error]:", err?.message);
      return res.status(500).json({ error: "Failed to verify session." });
    }
  });

  app.post("/api/auth/forgot-password/request", async (req, res): Promise<any> => {
    try {
      const cleanEmail = String(req.body?.email || req.body?.identifier || "").toLowerCase().trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: "कृपया सही रजिस्टर्ड ईमेल दर्ज करें। (Please enter a valid registered email address.)" });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const now = Date.now();
      const ip = String(req.ip || req.headers["x-forwarded-for"] || "unknown");
      const recentFpReqs = (otpIpTimestamps.get("fp_" + ip) || []).filter(ts => now - ts < 60000);
      if (recentFpReqs.length >= 15) {
        return res.status(429).json({ error: "Too many password reset requests. Please wait a minute and try again." });
      }
      recentFpReqs.push(now);
      otpIpTimestamps.set("fp_" + ip, recentFpReqs);

      const adminDb = getFirestore(firebaseAdminApp);
      const userDocSnap = await findUserDoc(adminDb, cleanEmail, true);

      // Strictly send OTP ONLY if an active account already exists for this email
      if (!userDocSnap) {
        return res.status(404).json({
          error: "इस ईमेल आईडी से कोई अकाउंट रजिस्टर्ड नहीं है। कृपया पहले नया अकाउंट बनाएं। (No account found with this email address.)"
        });
      }

      const userData = userDocSnap.data();
      if (userData.accountStatus === "deleted" || userData.accountStatus === "deactivated") {
        return res.status(403).json({
          error: "यह अकाउंट डिलीट या निष्क्रिय हो चुका है। (This account has been deleted or deactivated.)"
        });
      }
      if (userData.emailVerified === false) {
        return res.status(403).json({
          error: "यह ईमेल अभी सत्यापित नहीं है। कृपया पहले साइन-अप ईमेल सत्यापन पूरा करें।"
        });
      }

      const lastRequest = otpRateLimit.get("fp_" + cleanEmail);
      if (lastRequest && now - lastRequest < 60000) {
        const waitSec = Math.ceil((60000 - (now - lastRequest)) / 1000);
        return res.status(429).json({ error: `Please wait ${waitSec} seconds before requesting another OTP.` });
      }
      otpRateLimit.set("fp_" + cleanEmail, now);

      const targetUid = userData.uid;
      const otp = crypto.randomInt(100000, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1000);

      await adminDb.collection("otps").doc(cleanEmail).set({
        otp,
        expiresAt,
        attempts: 0,
        targetUid,
        purpose: "password_reset",
        createdAt: FieldValue.serverTimestamp()
      });

      const brevoApiKey = stripUnicode(process.env.BREVO_API_KEY);
      const fromEmail = stripUnicode(process.env.FROM_EMAIL);
      const fromName = stripUnicode(process.env.FROM_NAME) || "Sumora";
      const subject = "Sumora Password Reset Code";
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2>Reset Your Sumora Password</h2>
          <p>Use the verification code below to reset your password:</p>
          <h1 style="font-size: 36px; letter-spacing: 4px; color: #7c3aed; background: #f5f3ff; padding: 15px; text-align: center; border-radius: 8px;">${otp}</h1>
          <p>This code is valid for 10 minutes and can be used only once.</p>
          <p>If you did not request a password reset, your account remains safe and you can ignore this email.</p>
        </div>
      `;

      if (!brevoApiKey || !fromEmail) {
        otpRateLimit.delete("fp_" + cleanEmail);
        await adminDb.collection("otps").doc(cleanEmail).delete().catch(() => {});
        return res.status(503).json({ error: "Email delivery service is not configured." });
      }

      dailyOtpCount++;
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": brevoApiKey
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: cleanEmail }],
          subject,
          htmlContent
        })
      });

      if (!emailResponse.ok) {
        otpRateLimit.delete("fp_" + cleanEmail);
        await adminDb.collection("otps").doc(cleanEmail).delete().catch(() => {});
        return res.status(502).json({ error: "Failed to send verification OTP email." });
      }

      console.log(`[Auth API] Password reset OTP dispatched to ${cleanEmail}`);
      return res.json({ success: true, message: "Password reset OTP sent to your registered email address." });
    } catch (err: any) {
      console.error("[Forgot Password Request Error]:", err?.message);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  app.post("/api/auth/check-email", createRateLimiter("check_email", 30, 60000, "Too many email checks. Please wait a minute."), async (req, res): Promise<any> => {
    try {
      const cleanEmail = String(req.body?.email || "").toLowerCase().trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.json({ registered: false, error: "Invalid email format" });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);
      const registered = await isEmailAlreadyRegistered(adminDb, adminAuth, cleanEmail);
      return res.json({ registered });
    } catch (e) {
      console.error("[Auth API] /check-email Error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/forgot-password/verify-otp-only", createRateLimiter("fp_verify", 15, 60000, "Too many password reset OTP checks. Please wait a minute."), async (req, res): Promise<any> => {
    try {
      const cleanEmail = String(req.body?.email || req.body?.identifier || "").toLowerCase().trim();
      const cleanOtp = String(req.body?.otp || "").trim();
      if (!cleanEmail || !cleanOtp) {
        return res.status(400).json({ error: "Email and OTP are required." });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const userDocSnap = await findUserDoc(adminDb, cleanEmail, true);
      if (!userDocSnap) {
        return res.status(400).json({ error: "Invalid or expired verification code." });
      }

      const userData = userDocSnap.data();
      const uid = userData.uid;
      const otpRef = adminDb.collection("otps").doc(cleanEmail);

      const otpOutcome = await adminDb.runTransaction(async (transaction) => {
        const otpDoc = await transaction.get(otpRef);
        if (!otpDoc.exists) {
          return { status: "NO_OTP" as const };
        }
        const otpData = otpDoc.data()!;
        if (otpData.purpose !== "password_reset" || (otpData.targetUid && otpData.targetUid !== uid)) {
          return { status: "INVALID_SESSION" as const };
        }
        const now = Date.now();
        if (otpData.expiresAt.toMillis() < now) {
          transaction.delete(otpRef);
          return { status: "EXPIRED" as const };
        }
        if ((otpData.attempts || 0) >= 5) {
          transaction.delete(otpRef);
          return { status: "TOO_MANY_ATTEMPTS" as const };
        }
        if (otpData.otp !== cleanOtp) {
          const nextAttempts = (otpData.attempts || 0) + 1;
          if (nextAttempts >= 5) {
            transaction.delete(otpRef);
            return { status: "TOO_MANY_ATTEMPTS" as const };
          }
          transaction.update(otpRef, { attempts: nextAttempts });
          return { status: "INVALID_OTP" as const, remaining: 5 - nextAttempts };
        }
        return { status: "OK" as const };
      });

      if (otpOutcome.status === "NO_OTP") {
        return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
      }
      if (otpOutcome.status === "INVALID_SESSION") {
        return res.status(400).json({ error: "Invalid OTP session for this account." });
      }
      if (otpOutcome.status === "EXPIRED") {
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }
      if (otpOutcome.status === "TOO_MANY_ATTEMPTS") {
        return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
      }
      if (otpOutcome.status === "INVALID_OTP") {
        return res.status(400).json({ error: `Invalid OTP. ${otpOutcome.remaining} attempt(s) remaining.` });
      }

      return res.json({ success: true, message: "OTP verified. Proceed to password reset." });
    } catch (err: any) {
      console.error("[Verify OTP Only Error]:", err?.message);
      return res.status(500).json({ error: "Internal server error." });
    }
  });

  app.post("/api/auth/forgot-password/reset", createRateLimiter("fp_reset", 10, 60000, "Too many password reset attempts. Please wait a minute."), async (req, res): Promise<any> => {
    try {
      const cleanEmail = String(req.body?.email || req.body?.identifier || "").toLowerCase().trim();
      const cleanOtp = String(req.body?.otp || "").trim();
      const newPassword = req.body?.newPassword;
      const confirmNewPassword = req.body?.confirmNewPassword;

      if (!cleanEmail || !cleanOtp || !newPassword) {
        return res.status(400).json({ error: "Email, OTP, and new password are required." });
      }

      if (confirmNewPassword !== undefined && newPassword !== confirmNewPassword) {
        return res.status(400).json({ error: "New password and confirm password do not match." });
      }

      const pwCheck = validateStrongPassword(newPassword);
      if (!pwCheck.valid) {
        return res.status(400).json({ error: pwCheck.error });
      }

      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      const userDocSnap = await findUserDoc(adminDb, cleanEmail, true);
      if (!userDocSnap) {
        return res.status(400).json({ error: "Invalid or expired reset session." });
      }

      const userData = userDocSnap.data();
      const uid = userData.uid;
      const otpRef = adminDb.collection("otps").doc(cleanEmail);

      const otpOutcome = await adminDb.runTransaction(async (transaction) => {
        const otpDoc = await transaction.get(otpRef);
        if (!otpDoc.exists) {
          return { status: "NO_OTP" as const };
        }
        const otpData = otpDoc.data()!;
        if (otpData.purpose !== "password_reset" || (otpData.targetUid && otpData.targetUid !== uid)) {
          return { status: "INVALID_SESSION" as const };
        }
        const now = Date.now();
        if (otpData.expiresAt.toMillis() < now) {
          transaction.delete(otpRef);
          return { status: "EXPIRED" as const };
        }
        if ((otpData.attempts || 0) >= 5) {
          transaction.delete(otpRef);
          return { status: "TOO_MANY_ATTEMPTS" as const };
        }
        if (otpData.otp !== cleanOtp) {
          const nextAttempts = (otpData.attempts || 0) + 1;
          if (nextAttempts >= 5) {
            transaction.delete(otpRef);
            return { status: "TOO_MANY_ATTEMPTS" as const };
          }
          transaction.update(otpRef, { attempts: nextAttempts });
          return { status: "INVALID_OTP" as const };
        }
        // Single-use enforcement: delete OTP atomically upon reset
        transaction.delete(otpRef);
        return { status: "OK" as const };
      });

      if (otpOutcome.status === "NO_OTP") {
        return res.status(400).json({ error: "No pending OTP found. Please request a new one." });
      }
      if (otpOutcome.status === "INVALID_SESSION") {
        return res.status(400).json({ error: "Invalid OTP session for this account." });
      }
      if (otpOutcome.status === "EXPIRED") {
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }
      if (otpOutcome.status === "TOO_MANY_ATTEMPTS") {
        return res.status(429).json({ error: "Too many failed attempts. Please request a new OTP." });
      }
      if (otpOutcome.status === "INVALID_OTP") {
        return res.status(400).json({ error: "Invalid OTP. Password reset aborted." });
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      await adminAuth.updateUser(uid, { password: newPassword });

      await adminDb.collection("users").doc(uid).update({
        passwordHash,
        updatedAt: FieldValue.serverTimestamp(),
        passwordUpdatedAt: FieldValue.serverTimestamp()
      });

      // Revoke all existing sessions / refresh tokens across all devices
      try {
        await adminAuth.revokeRefreshTokens(uid);
      } catch (revokeErr: any) {
        console.warn("[Auth API] Notice revoking refresh tokens:", revokeErr?.message);
      }

      otpRateLimit.delete("fp_" + cleanEmail);
      otpRateLimit.delete(cleanEmail);

      // Do NOT return customToken: user must sign in explicitly with the new password
      return res.json({
        success: true,
        requireRelogin: true,
        message: "Password updated successfully. Please log in with your new password."
      });
    } catch (err: any) {
      console.error("[Reset Password Error]:", err?.message);
      return res.status(500).json({ error: "Internal server error during password reset." });
    }
  });

  app.post("/api/auth/logout", async (req, res): Promise<any> => {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ") && firebaseAdminApp) {
        const idToken = authHeader.split("Bearer ")[1]?.trim();
        if (idToken) {
          const adminAuth = getAuth(firebaseAdminApp);
          const adminDb = getFirestore(firebaseAdminApp);
          try {
            const decoded = await adminAuth.verifyIdToken(idToken);
            await adminDb.collection("users").doc(decoded.uid).set({
              lastLogoutAt: FieldValue.serverTimestamp()
            }, { merge: true });
          } catch {
            // Token may already be expired/revoked
          }
        }
      }
      return res.json({ success: true, message: "Logged out successfully." });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to log out cleanly." });
    }
  });

  app.post("/api/auth/logout-all", createRateLimiter("logout_all", 15, 60000, "Too many logout-all requests."), async (req, res): Promise<any> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (!idToken || !firebaseAdminApp) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const adminAuth = getAuth(firebaseAdminApp);
      const adminDb = getFirestore(firebaseAdminApp);
      let decodedToken;
      try {
        decodedToken = await adminAuth.verifyIdToken(idToken, true);
      } catch {
        return res.status(401).json({ error: "Invalid or revoked token." });
      }

      const uid = decodedToken.uid;
      await adminAuth.revokeRefreshTokens(uid);
      await adminDb.collection("users").doc(uid).set({
        lastLogoutAt: FieldValue.serverTimestamp(),
        allSessionsRevokedAt: FieldValue.serverTimestamp()
      }, { merge: true });

      return res.json({ success: true, message: "Logged out from all devices successfully." });
    } catch (err: any) {
      console.error("[Logout All Error]:", err?.message);
      return res.status(500).json({ error: "Failed to revoke all device sessions." });
    }
  });

  app.post("/api/auth/set-username", createRateLimiter("set_username", 15, 60000, "Too many username update attempts."), async (req, res): Promise<any> => {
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
        decodedToken = await adminAuth.verifyIdToken(idToken, true);
      } catch (e) {
        return res.status(401).json({ error: "Invalid or revoked token" });
      }

      let { username } = req.body;
      if (!username || typeof username !== "string") {
        return res.status(400).json({ error: "Username is required." });
      }

      username = username.toLowerCase().trim();

      if (!/^[a-z0-9_.]{3,20}$/.test(username)) {
        return res.status(400).json({ error: "Username must be 3-20 characters long and can only contain lowercase letters, numbers, underscores, and dots." });
      }

      const { isSafeWord } = await import("./src/lib/moderation.js");
      if (!isSafeWord(username)) {
        return res.status(400).json({ error: "This username is unavailable." });
      }

      const uid = decodedToken.uid;
      const userRef = adminDb.collection("users").doc(uid);
      const usernameRef = adminDb.collection("usernames").doc(username);

      const txnStatus = await adminDb.runTransaction(async (transaction) => {
        const [userDoc, usernameDoc, existingLowerQuery, existingExactQuery] = await Promise.all([
          transaction.get(userRef),
          transaction.get(usernameRef),
          transaction.get(adminDb.collection("users").where("usernameLowercase", "==", username).limit(1)),
          transaction.get(adminDb.collection("users").where("username", "==", username).limit(1))
        ]);

        if (userDoc.exists && userDoc.data()?.username) {
          return "ALREADY_SET";
        }

        if (usernameDoc.exists || !existingLowerQuery.empty || !existingExactQuery.empty) {
          return "NOT_UNIQUE";
        }

        const email = String(decodedToken.email || "").toLowerCase().trim();

        transaction.set(usernameRef, {
          uid,
          username,
          claimedAt: FieldValue.serverTimestamp(),
          permanentlyReserved: true,
          status: "active"
        });

        transaction.set(userRef, {
          uid,
          email,
          emailLowercase: email,
          username,
          usernameLowercase: username,
          displayName: username,
          accountStatus: "active",
          hasSetCustomUsername: true,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });

        return "OK";
      });

      if (txnStatus === "ALREADY_SET") {
        return res.status(400).json({ error: "Username has already been set for this account." });
      }
      if (txnStatus === "NOT_UNIQUE") {
        return res.status(409).json({ error: "This username is already taken." });
      }

      return res.json({ success: true, message: "Username set successfully." });
    } catch (err: any) {
      console.error("[Set Username Error]", err?.message);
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

  // SECURE SERVER-SIDE CLOUDINARY UPLOAD PROXY (Authenticated + revocable token check + strict MIME/size validation)
  app.post("/api/upload-to-cloudinary", createRateLimiter("upload_cloudinary", 15, 60000, "Upload limit reached. Please wait a minute before uploading again."), async (req, res): Promise<any> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ") || !firebaseAdminApp) {
        return res.status(401).json({ error: "Unauthorized: Please log in to upload." });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (!idToken) {
        return res.status(401).json({ error: "Unauthorized: Missing token." });
      }
      let decodedUploadUser: any = null;
      try {
        decodedUploadUser = await getAuth(firebaseAdminApp).verifyIdToken(idToken, true);
      } catch {
        return res.status(401).json({ error: "Session expired or revoked. Please log in again." });
      }
      if (decodedUploadUser.email_verified !== true) {
        return res.status(403).json({ error: "Please verify your email before uploading." });
      }

      const { fileData } = req.body;
      if (!fileData || typeof fileData !== "string") {
        return res.status(400).json({ error: "Missing or invalid fileData parameter." });
      }
      if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(fileData)) {
        return res.status(400).json({ error: "Invalid image format. Only JPEG, PNG, WEBP, or GIF images are allowed." });
      }
      if (fileData.length > 12 * 1024 * 1024) {
        return res.status(413).json({ error: "Uploaded image exceeds maximum permitted size." });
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


  // Middleware to verify admin access (Strictly ONLY harivant77@gmail.com with active verified session & DB record)
  const verifyAdmin = async (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing or malformed Authorization header." });
    }
    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Invalid Authorization Bearer Token representation." });
    }
    if (!firebaseAdminApp) {
      return res.status(500).json({ error: "Firebase Admin is not configured." });
    }
    try {
      const adminAuth = getAuth(firebaseAdminApp);
      const adminDb = getFirestore(firebaseAdminApp);
      const decodedToken = await adminAuth.verifyIdToken(idToken, true);
      const uid = decodedToken.uid;
      const emailLower = String(decodedToken.email || "").toLowerCase().trim();
      const DESIGNATED_ADMIN_EMAIL = "harivant77@gmail.com";

      if (emailLower !== DESIGNATED_ADMIN_EMAIL || decodedToken.email_verified !== true) {
        return res.status(403).json({ error: "Forbidden: Not an admin." });
      }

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
      } else {
        await adminDocRef.set({
          role: "admin",
          isActive: true,
          isSuperAdmin: true,
          email: DESIGNATED_ADMIN_EMAIL,
          createdAt: new Date().toISOString()
        });
        isAdmin = true;
        isSuperAdmin = true;
      }

      if (!isAdmin) {
        return res.status(403).json({ error: "Forbidden: Not an admin." });
      }

      req.user = decodedToken;
      req.adminData = { role: "admin", isSuperAdmin };
      next();
    } catch (err: any) {
      console.error("[Verify Admin] Error verifying token:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
    }
  };

  app.post("/api/auth/verify-admin", createRateLimiter("verify_admin", 30, 60000, "Too many admin verification attempts."), verifyAdmin, (req: any, res: any) => {
    res.json({ isAdmin: true, isSuperAdmin: req.adminData?.isSuperAdmin === true });
  });

  // SECURE FCM DEVICE TOKEN REGISTRATION (Supports immediate pre-login Android registration + authenticated UID binding)
  app.post("/api/fcm/register", createRateLimiter("fcm_register", 30, 60000, "Too many notification registration attempts."), async (req, res): Promise<any> => {
    try {
      if (!firebaseAdminApp) {
        return res.status(503).json({ error: "Firebase Admin is not configured." });
      }
      const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
      const platform = req.body?.platform === "android" ? "android" : "";
      const appName = req.body?.app === "sumora" ? "sumora" : "";

      if (!rawToken || rawToken.length < 20 || rawToken.length > 512 || !/^[a-zA-Z0-9:_\-]+$/.test(rawToken)) {
        return res.status(400).json({ error: "Invalid FCM registration token." });
      }
      if (platform !== "android" || appName !== "sumora") {
        return res.status(400).json({ error: "Unsupported platform or application identifier." });
      }

      const adminDb = getFirestore(firebaseAdminApp);
      const adminAuth = getAuth(firebaseAdminApp);

      let verifiedUid: string | null = null;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const idToken = authHeader.split("Bearer ")[1]?.trim();
        if (idToken) {
          try {
            const decoded = await adminAuth.verifyIdToken(idToken, true);
            verifiedUid = decoded.uid;
          } catch {
            return res.status(401).json({ error: "Invalid or expired authorization token." });
          }
        }
      }

      const tokenRef = adminDb.collection("fcm_tokens").doc(rawToken);
      const existingSnap = await tokenRef.get();
      const existingUid = existingSnap.exists ? (existingSnap.data()?.uid || null) : null;
      const effectiveUid = verifiedUid || existingUid;

      await tokenRef.set({
        token: rawToken,
        uid: effectiveUid,
        platform: "android",
        app: "sumora",
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existingSnap.exists ? (existingSnap.data()?.createdAt || FieldValue.serverTimestamp()) : FieldValue.serverTimestamp()
      }, { merge: true });

      if (verifiedUid) {
        await adminDb.collection("users").doc(verifiedUid).set({
          fcmToken: rawToken,
          fcmTokenUpdatedAt: FieldValue.serverTimestamp()
        }, { merge: true }).catch(() => {});
      }

      return res.json({ success: true, uid: effectiveUid });
    } catch (e: any) {
      console.error("[FCM Register API Error]:", e?.message);
      return res.status(500).json({ error: "Failed to register notification token." });
    }
  });

  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS
  app.post("/api/send-notification", createRateLimiter("send_notification", 30, 60000, "Too many notification requests."), verifyAdmin, async (req: any, res: any): Promise<any> => {
    const cleanTitle = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const cleanMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const cleanImageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    const cleanPostId = typeof req.body?.postId === "string" ? req.body.postId.trim() : "";

    if (!cleanTitle || !cleanMessage) {
      return res.status(400).json({ error: "Notification title and message are required." });
    }
    if (cleanTitle.length > 120 || cleanMessage.length > 500) {
      return res.status(400).json({ error: "Notification title or message exceeds allowed length." });
    }
    if (cleanImageUrl && !isSafeHttpUrl(cleanImageUrl)) {
      return res.status(400).json({ error: "Notification image URL must be a valid HTTP/HTTPS link." });
    }
    if (cleanPostId && !isSafeDocId(cleanPostId)) {
      return res.status(400).json({ error: "Invalid postId format." });
    }

    const adminDb = getFirestore(firebaseAdminApp!);
    const adminMessaging = getMessaging(firebaseAdminApp!);
    
    try {
      await adminDb.collection("notifications").add({
        title: cleanTitle,
        message: cleanMessage,
        imageUrl: cleanImageUrl || null,
        postId: cleanPostId || null,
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
      const uniqueTokens = [...new Set(activeTokens.filter(t => t.length >= 20))];
      if (uniqueTokens.length === 0) return res.json({ success: true, message: "Stored in notifications log, no registered FCM device tokens yet." });
      let successCount = 0;
      let failureCount = 0;
      const batchSize = 500;
      const permanentErrors = new Set([
        "messaging/registration-token-not-registered",
        "messaging/invalid-registration-token",
        "messaging/invalid-argument"
      ]);

      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const tokenBatch = uniqueTokens.slice(i, i + batchSize);
        const response = await adminMessaging.sendEachForMulticast({
          tokens: tokenBatch,
          notification: {
            title: cleanTitle,
            body: cleanMessage,
            imageUrl: cleanImageUrl || undefined,
          },
          android: {
            priority: "high",
            notification: {
              channelId: "fcm_default_channel",
              sound: "default",
              icon: "ic_stat_notification",
              color: "#8115cd",
              defaultSound: true,
              defaultVibrateTimings: true
            }
          },
          data: {
            title: cleanTitle,
            message: cleanMessage,
            imageUrl: cleanImageUrl || "",
            postId: cleanPostId || "",
            click_action: "FLUTTER_NOTIFICATION_CLICK"
          }
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
        const deadTokens = response.responses
          .map((resp, idx) => (!resp.success && resp.error && permanentErrors.has(resp.error.code) ? tokenBatch[idx] : null))
          .filter(Boolean) as string[];
        if (deadTokens.length > 0) {
          for (const deadToken of deadTokens) {
            const querySnap = await adminDb.collection("users").where("fcmToken", "==", deadToken).get();
            for (const docSnap of querySnap.docs) {
              await adminDb.collection("users").doc(docSnap.id).update({ fcmToken: null }).catch(() => {});
            }
            await adminDb.collection("fcm_tokens").doc(deadToken).delete().catch(() => {});
          }
        }
      }
      return res.json({ success: true, successCount, failureCount, totalTokensAttempted: uniqueTokens.length });
    } catch (e: any) {
      return res.status(500).json({ error: "FCM Multicast delivery failed.", details: e.message });
    }
  });


  app.post("/api/admin/approve-upload", createRateLimiter("admin_action", 30, 60000, "Too many admin actions."), verifyAdmin, async (req: any, res: any) => {
    try {
      const { uploadId } = req.body;
      if (!isSafeDocId(uploadId)) {
        return res.status(400).json({ error: "Invalid uploadId parameter." });
      }
      const adminDb = getFirestore(firebaseAdminApp!);
      
      const uploadRef = adminDb.collection("upload_queue").doc(uploadId.trim());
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

  app.post("/api/admin/reject-upload", createRateLimiter("admin_action", 30, 60000, "Too many admin actions."), verifyAdmin, async (req: any, res: any) => {
    try {
      const { uploadId } = req.body;
      if (!isSafeDocId(uploadId)) {
        return res.status(400).json({ error: "Invalid uploadId parameter." });
      }
      const adminDb = getFirestore(firebaseAdminApp!);
      await adminDb.collection("upload_queue").doc(uploadId.trim()).delete();
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/admin/delete-pin", createRateLimiter("admin_action", 30, 60000, "Too many admin actions."), verifyAdmin, async (req: any, res: any) => {
    try {
      const { pinId } = req.body;
      if (!isSafeDocId(pinId)) {
        return res.status(400).json({ error: "Invalid pinId parameter." });
      }
      const cleanPinId = pinId.trim();
      const adminDb = getFirestore(firebaseAdminApp!);
      await adminDb.collection("posts").doc(cleanPinId).delete();
      await adminDb.collection("deleted_pins").doc(cleanPinId).set({
        deletedAt: FieldValue.serverTimestamp(),
        deletedBy: req.user.uid
      });
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/user/delete-own-post", createRateLimiter("user_delete_post", 15, 60000, "Too many post delete attempts."), async (req: any, res: any) => {
    try {
      if (!firebaseAdminApp) {
        return res.status(503).json({ error: "Firebase Admin is not configured." });
      }
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized: No token provided." });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (!idToken) {
        return res.status(401).json({ error: "Invalid token format." });
      }
      const adminAuth = getAuth(firebaseAdminApp);
      const decodedToken = await adminAuth.verifyIdToken(idToken, true);
      const uid = decodedToken.uid;
      const userEmail = decodedToken.email || "";

      const { postId } = req.body;
      if (!isSafeDocId(postId)) {
        return res.status(400).json({ error: "Missing or invalid postId parameter." });
      }
      const cleanPostId = postId.trim();

      const adminDb = getFirestore(firebaseAdminApp);
      const postRef = adminDb.collection("posts").doc(cleanPostId);
      const postSnap = await postRef.get();

      if (!postSnap.exists) {
        return res.status(404).json({ error: "Post not found in curation database." });
      }

      const postData = postSnap.data()!;
      const authorUid = postData.author?.uid || '';
      const authorEmail = postData.author?.email || '';

      if (authorUid === uid || (authorEmail && authorEmail === userEmail)) {
        await postRef.delete();
        await adminDb.collection("deleted_pins").doc(cleanPostId).set({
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

  app.post("/api/admin/create-pin", createRateLimiter("admin_action", 30, 60000, "Too many admin actions."), verifyAdmin, async (req: any, res: any) => {
    try {
      const { newPin } = req.body;
      if (!newPin || typeof newPin !== "object") {
        return res.status(400).json({ error: "Invalid pin payload." });
      }
      const cleanTitle = typeof newPin.title === "string" ? newPin.title.trim() : "";
      const cleanImageUrl = typeof newPin.imageUrl === "string" ? newPin.imageUrl.trim() : "";
      const cleanDesc = typeof newPin.description === "string" ? newPin.description.trim() : "";
      if (!cleanTitle || cleanTitle.length > 100) {
        return res.status(400).json({ error: "Pin title is required (max 100 characters)." });
      }
      if (!isSafeHttpUrl(cleanImageUrl)) {
        return res.status(400).json({ error: "Valid HTTP/HTTPS imageUrl is required." });
      }
      const { isSafeWord } = await import("./src/lib/moderation.js");
      if (!isSafeWord(cleanTitle) || !isSafeWord(cleanDesc)) {
        return res.status(400).json({ error: "Content moderation rejected inappropriate text." });
      }

      const adminDb = getFirestore(firebaseAdminApp!);
      
      if (newPin.category && typeof newPin.category === "string" && newPin.category.trim() !== 'All') {
        const categoryId = newPin.category.trim().slice(0, 40);
        const categoryRef = adminDb.collection("categories").doc(categoryId);
        const catSnap = await categoryRef.get();
        if (!catSnap.exists) {
          await categoryRef.set({ name: categoryId, createdAt: FieldValue.serverTimestamp() });
        }
      }

      const postData = {
        imageUrl: cleanImageUrl,
        thumbnailUrl: (newPin.thumbnailUrl && isSafeHttpUrl(newPin.thumbnailUrl)) ? newPin.thumbnailUrl.trim() : cleanImageUrl,
        title: cleanTitle,
        caption: cleanDesc.slice(0, 800),
        category: (typeof newPin.category === "string" && newPin.category.trim()) ? newPin.category.trim().slice(0, 40) : 'All',
        tags: Array.isArray(newPin.tags) ? newPin.tags.slice(0, 10).map((t: any) => String(t).trim()).filter(Boolean) : [],
        author: {
          name: (typeof newPin.author?.name === "string" && newPin.author.name.trim()) ? newPin.author.name.trim().slice(0, 60) : 'Sumora Creator',
          avatar: (newPin.author?.avatar && isSafeHttpUrl(newPin.author.avatar)) ? newPin.author.avatar.trim() : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          email: typeof newPin.author?.email === "string" ? newPin.author.email.trim().slice(0, 120) : ''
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

  app.post("/api/admin/delete-user", createRateLimiter("admin_action", 30, 60000, "Too many admin actions."), verifyAdmin, async (req: any, res: any) => {
    try {
      const { uid } = req.body;
      if (req.adminData?.isSuperAdmin !== true) {
        return res.status(403).json({ error: "Forbidden: Super Admin only." });
      }
      if (!isSafeDocId(uid)) {
        return res.status(400).json({ error: "Invalid uid parameter." });
      }
      const targetUid = uid.trim();
      if (targetUid === req.user?.uid) {
        return res.status(400).json({ error: "Admin cannot delete their own admin account from this endpoint." });
      }
      
      const adminAuth = getAuth(firebaseAdminApp!);
      const adminDb = getFirestore(firebaseAdminApp!);
      
      try {
        await adminAuth.deleteUser(targetUid);
      } catch (e) {}
      await adminDb.collection("users").doc(targetUid).delete();
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // COMPLETE USER DATA PURGE ON DELETING ACCOUNT (Identity-verified + permanent username reservation)
  app.post("/api/user/delete-account-completely", createRateLimiter("delete_account", 10, 60000, "Too many account deletion requests."), async (req, res): Promise<any> => {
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
      let decodedToken;
      try {
        decodedToken = await adminAuth.verifyIdToken(idToken, true);
      } catch (tokenErr: any) {
        return res.status(401).json({ error: "Session expired or revoked. Please log in again before deleting your account." });
      }

      const uid = decodedToken.uid;
      const email = String(decodedToken.email || "").toLowerCase().trim();
      const { password, confirmText } = req.body || {};

      if (String(confirmText || "").trim().toUpperCase() !== "DELETE") {
        return res.status(400).json({ error: "Confirmation failed: please type DELETE to confirm account deletion." });
      }

      // 1. Fetch user profile & verify identity before irreversible deletion
      const userDoc = await adminDb.collection("users").doc(uid).get();
      let username = "";
      if (userDoc.exists) {
        const userData = userDoc.data()!;
        username = userData.username || "";
        if (userData.passwordHash) {
          if (!password || typeof password !== "string") {
            return res.status(400).json({ error: "Password is required to confirm account deletion." });
          }
          const isPwValid = await bcrypt.compare(password, userData.passwordHash);
          if (!isPwValid) {
            return res.status(401).json({ error: "Incorrect password. Account deletion aborted." });
          }
        }
      } else {
        // Require recent login (< 10 min) if profile doc absent
        const authTime = decodedToken.auth_time || 0;
        if (Date.now() / 1000 - authTime > 600) {
          return res.status(401).json({ error: "Please log in again before deleting your account." });
        }
      }

      // 2. Revoke all active refresh tokens immediately
      await adminAuth.revokeRefreshTokens(uid).catch(() => {});

      // 3. Delete user profile from "users" collection and clean pending OTPs
      await adminDb.collection("users").doc(uid).delete();
      if (email) {
        await adminDb.collection("otps").doc(email).delete().catch(() => {});
      }

      // 4. Retain username permanently in "usernames" registry (Never re-allocated even after deletion)
      if (username) {
        const cleanUsername = username.toLowerCase().trim();
        await adminDb.collection("usernames").doc(cleanUsername).set({
          uid: "retired_" + uid,
          username: cleanUsername,
          status: "retired_permanent",
          permanentlyReserved: true,
          retiredAt: FieldValue.serverTimestamp()
        }, { merge: true });
      }

      // 5. Delete "upload_queue", "likes", "saved_posts", "fcm_tokens", and user-authored "posts"
      const cleanupQueries: Promise<any>[] = [
        adminDb.collection("upload_queue").where("uid", "==", uid).get().then(async (snap) => {
          if (snap.empty) return;
          const batch = adminDb.batch();
          snap.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }),
        adminDb.collection("likes").where("uid", "==", uid).get().then(async (snap) => {
          if (snap.empty) return;
          const batch = adminDb.batch();
          snap.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }),
        adminDb.collection("saved_posts").where("uid", "==", uid).get().then(async (snap) => {
          if (snap.empty) return;
          const batch = adminDb.batch();
          snap.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }),
        adminDb.collection("fcm_tokens").where("uid", "==", uid).get().then(async (snap) => {
          if (snap.empty) return;
          const batch = adminDb.batch();
          snap.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }),
        adminDb.collection("posts").where("author.uid", "==", uid).get().then(async (snap) => {
          if (snap.empty) return;
          const batch = adminDb.batch();
          snap.forEach(d => batch.delete(d.ref));
          await batch.commit();
        })
      ];

      if (email) {
        cleanupQueries.push(
          adminDb.collection("posts").where("author.email", "==", email).get().then(async (snap) => {
            if (snap.empty) return;
            const batch = adminDb.batch();
            snap.forEach(d => batch.delete(d.ref));
            await batch.commit();
          })
        );
      }

      await Promise.allSettled(cleanupQueries);

      // 6. Delete user from Firebase Authentication
      try {
        await adminAuth.deleteUser(uid);
      } catch (err) {
        console.error(`[Account Delete API] Failed to delete user from Firebase Auth:`, err);
      }

      return res.json({ success: true, message: "Account deleted completely. Your username remains permanently retired." });
    } catch (e: any) {
      console.error(`[Account Delete API] Error deleting user:`, e?.message);
      return res.status(500).json({ error: e?.message || "Failed to delete account." });
    }
  });

  // PROFESSIONAL BACKEND-ONLY UPLOAD VALIDATION & TAG MANAGEMENT SYSTEM
  app.post("/api/submit-upload", createRateLimiter("submit_upload", 15, 60000, "Too many upload submissions. Please wait a minute."), async (req, res): Promise<any> => {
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
      decodedToken = await adminAuth.verifyIdToken(idToken, true);
      uid = decodedToken.uid;
    } catch (err: any) {
      console.error("[Submit Upload API] verifyIdToken failed:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or revoked." });
    }

    if (decodedToken.email_verified !== true) {
      return res.status(403).json({ error: "Please verify your email address before submitting uploads." });
    }

    try {
      const { imageUrl, thumbnailUrl, title, description, tags, category } = req.body;

      if (!isSafeHttpUrl(imageUrl)) {
        return res.status(400).json({ error: "Upload rejected: Valid HTTP/HTTPS imageUrl is required." });
      }
      if (thumbnailUrl && !isSafeHttpUrl(thumbnailUrl)) {
        return res.status(400).json({ error: "Upload rejected: Invalid thumbnailUrl." });
      }

      // 2. Validate Title & Description Constraint
      const trimmedTitle = (typeof title === "string" ? title : "").trim();
      const trimmedDesc = (typeof description === "string" ? description : "").trim();
      if (!trimmedTitle || trimmedTitle.length > 100) {
        return res.status(400).json({ error: "Upload rejected: Title is required (1-100 characters)." });
      }
      if (trimmedDesc.length > 800) {
        return res.status(400).json({ error: "Upload rejected: Description must not exceed 800 characters." });
      }

      const { isSafeWord } = await import("./src/lib/moderation.js");
      if (!isSafeWord(trimmedTitle) || !isSafeWord(trimmedDesc)) {
        return res.status(400).json({ error: "Upload rejected: Inappropriate content detected in title or description." });
      }

      // 3. Parse and Validate Tags Constraints
      let rawTags: string[] = [];
      if (Array.isArray(tags)) {
        rawTags = tags;
      } else if (typeof tags === "string") {
        rawTags = tags.split(",").map(t => t.trim());
      }

      // Filter out empty tag elements & moderate
      const cleanRawTags = rawTags
        .map(t => (typeof t === "string" ? t : "").trim().slice(0, 30))
        .filter(t => t.length > 0 && isSafeWord(t));

      if (cleanRawTags.length < 2) {
        return res.status(400).json({ error: "Upload rejected: At least 2 valid safe tags are required." });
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

  // DEDICATED APK DOWNLOAD ROUTE: Serves verified local APK, configured APK_DOWNLOAD_URL, or GitHub Release binary
  const handleApkDownload = async (_req: any, res: any) => {
    const filename = "Sumora-v1.1.0-release.apk";
    const localDistPath = path.join(process.cwd(), "dist", filename);
    const localPublicPath = path.join(process.cwd(), "public", filename);

    if (fs.existsSync(localDistPath) && fs.statSync(localDistPath).size > 1_000_000) {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.sendFile(localDistPath);
    }
    if (fs.existsSync(localPublicPath) && fs.statSync(localPublicPath).size > 1_000_000) {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.sendFile(localPublicPath);
    }

    const customApkUrl = (process.env.APK_DOWNLOAD_URL || "").trim();
    if (customApkUrl && /^https:\/\//i.test(customApkUrl)) {
      return res.redirect(302, customApkUrl);
    }

    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_RELEASE_TOKEN || "").trim();
    const ghRepo = (process.env.GITHUB_REPO || "sortscomedy216-ui/Sumora-app").trim();
    const publicReleaseUrl = `https://github.com/${ghRepo}/releases/latest/download/${filename}`;

    if (ghToken) {
      try {
        const releaseResp = await fetch(`https://api.github.com/repos/${ghRepo}/releases/latest`, {
          headers: {
            Authorization: `Bearer ${ghToken}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Sumora-Server"
          }
        });
        if (releaseResp.ok) {
          const releaseJson: any = await releaseResp.json();
          const apkAsset = Array.isArray(releaseJson?.assets)
            ? releaseJson.assets.find((a: any) => typeof a?.name === "string" && a.name.endsWith(".apk") && a.size > 1_000_000)
            : null;
          if (apkAsset?.url) {
            const assetResp = await fetch(apkAsset.url, {
              headers: {
                Authorization: `Bearer ${ghToken}`,
                Accept: "application/octet-stream",
                "User-Agent": "Sumora-Server"
              },
              redirect: "follow"
            });
            if (assetResp.ok && assetResp.body) {
              res.setHeader("Content-Type", "application/vnd.android.package-archive");
              res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
              if (apkAsset.size) res.setHeader("Content-Length", String(apkAsset.size));
              const { Readable } = await import("stream");
              return Readable.fromWeb(assetResp.body as any).pipe(res);
            }
          }
        }
      } catch (err: any) {
        console.warn("[APK Download] Authenticated GitHub release fetch failed:", err?.message || err);
      }
    }

    // Verify public release asset is actually reachable before redirecting so browsers never save a 9-byte 404 as .apk
    try {
      const headResp = await fetch(publicReleaseUrl, { method: "HEAD", redirect: "follow" });
      const contentLen = Number(headResp.headers.get("content-length") || "0");
      if (headResp.ok && contentLen > 1_000_000) {
        return res.redirect(302, publicReleaseUrl);
      }
    } catch {
      // Fall through to helpful 404 response
    }

    return res.status(404).json({
      error: "APK download unavailable publicly because the GitHub repository is private or no release APK (>1MB) is published yet.",
      hint: "Set APK_DOWNLOAD_URL or a read-only GH_RELEASE_TOKEN on Render, or publish the release APK to a public location."
    });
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
    // Block any accidental exposure of server files, source maps, or dotfile probes (except /.well-known/)
    app.use((req, res, next) => {
      const lowerPath = req.path.toLowerCase();
      if (
        lowerPath.endsWith(".map") ||
        lowerPath.includes("server.cjs") ||
        lowerPath.includes("server.ts") ||
        (lowerPath.startsWith("/.") && !lowerPath.startsWith("/.well-known/"))
      ) {
        return res.status(404).end();
      }
      return next();
    });
    app.use(express.static(distPath, { dotfiles: "deny" }));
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
