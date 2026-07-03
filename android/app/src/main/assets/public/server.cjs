var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/lib/moderation.ts
var moderation_exports = {};
__export(moderation_exports, {
  bannedWords: () => bannedWords,
  isSafeWord: () => isSafeWord
});
function isSafeWord(text) {
  if (!text) return true;
  let normalized = text.toLowerCase();
  normalized = normalized.replace(/0/g, "o");
  normalized = normalized.replace(/3/g, "e");
  normalized = normalized.replace(/1/g, "i");
  normalized = normalized.replace(/4/g, "a");
  normalized = normalized.replace(/5/g, "s");
  normalized = normalized.replace(/7/g, "t");
  normalized = normalized.replace(/8/g, "b");
  normalized = normalized.replace(/\$/g, "s");
  normalized = normalized.replace(/@/g, "a");
  normalized = normalized.replace(/\*/g, "");
  for (const word of bannedWords) {
    if (normalized.includes(word)) {
      return false;
    }
  }
  return true;
}
var bannedWords;
var init_moderation = __esm({
  "src/lib/moderation.ts"() {
    bannedWords = [
      "pron",
      "porn",
      "pr0n",
      "p0rn",
      "sex",
      "s3x",
      "fuck",
      "f*ck",
      "f**k",
      "fck",
      "nude",
      "nudity",
      "naked",
      "prostitute",
      "prostitution",
      "escort",
      "rape",
      "incest",
      "abuse",
      "terror",
      "terrorism",
      "extremism",
      "bomb",
      "gun",
      "murder",
      "suicide",
      "selfharm",
      "self-harm",
      "drug",
      "narcotic",
      "illegal",
      "money laundering",
      "fraud",
      "scam",
      "hack",
      "phishing",
      "malware",
      "racist",
      "racism",
      "nigger",
      "nigga",
      "faggot",
      "hate",
      "violent",
      "crime",
      "trafficking",
      "animal abuse",
      "bitch",
      "slut",
      "whore",
      "cunt",
      "dick",
      "cock",
      "pussy",
      "vagina",
      "penis",
      "asshole",
      "shit",
      "bastard"
    ];
  }
});

// server.ts
var import_dotenv = __toESM(require("dotenv"), 1);
var import_express = __toESM(require("express"), 1);
var import_cors = __toESM(require("cors"), 1);
var import_path = __toESM(require("path"), 1);
var import_crypto = __toESM(require("crypto"), 1);
var import_bcryptjs = __toESM(require("bcryptjs"), 1);
var import_cookie_parser = __toESM(require("cookie-parser"), 1);
var import_url = require("url");
var import_vite = require("vite");
var import_app = require("firebase-admin/app");
var import_firestore = require("firebase-admin/firestore");
var import_auth = require("firebase-admin/auth");
var import_messaging = require("firebase-admin/messaging");
var import_meta = {};
import_dotenv.default.config();
process.on("uncaughtException", (err) => {
  console.error("[Server Error] Uncaught Exception caught:", err?.stack || err);
});
process.on("unhandledRejection", (reason, promise) => {
  console.error("[Server Error] Unhandled Promise Rejection at:", promise, "reason:", reason);
});
var resolvedFilename = typeof __filename !== "undefined" ? __filename : typeof import_meta !== "undefined" && import_meta.url ? (0, import_url.fileURLToPath)(import_meta.url) : import_path.default.resolve(process.cwd(), "server.ts");
var resolvedDirname = typeof __dirname !== "undefined" ? __dirname : import_path.default.dirname(resolvedFilename);
var firebaseAdminApp = null;
try {
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "vedo-6afb8";
  if ((0, import_app.getApps)().length === 0) {
    const saKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (saKey) {
      try {
        const serviceAccount = JSON.parse(saKey.trim());
        firebaseAdminApp = (0, import_app.initializeApp)({
          credential: (0, import_app.cert)(serviceAccount),
          projectId: serviceAccount.project_id || targetProjectId
        });
        console.log(`[Firebase Admin] Successfully initialized with custom Service Account Key for Project: ${serviceAccount.project_id || targetProjectId}`);
      } catch (saErr) {
        console.error("[Firebase Admin] Failed to initialize with custom Service Account Key JSON:", saErr?.message);
        firebaseAdminApp = (0, import_app.initializeApp)({
          projectId: targetProjectId
        });
        console.log(`[Firebase Admin] Initialized fallback explicit Project ID: ${targetProjectId}`);
      }
    } else {
      firebaseAdminApp = (0, import_app.initializeApp)({
        projectId: targetProjectId
      });
      console.log(`[Firebase Admin] Successfully initialized with explicit Project ID: ${targetProjectId}`);
    }
  } else {
    firebaseAdminApp = (0, import_app.getApp)();
  }
} catch (err) {
  console.warn("[Firebase Admin] Failed project ID initialization, attempting parameterless default:", err?.message);
  try {
    firebaseAdminApp = (0, import_app.initializeApp)();
    console.log("[Firebase Admin] Initialized default fallback.");
  } catch (fallbackErr) {
    console.error("[Firebase Admin] Fatal: Failed all Admin SDK initialization options:", fallbackErr?.message);
  }
}
async function startServer() {
  const app = (0, import_express.default)();
  app.set("trust proxy", 1);
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3e3;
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
  const debugBrevo = () => {
    const key = process.env.BREVO_API_KEY;
    const fromEmail = process.env.FROM_EMAIL;
    const fromName = process.env.FROM_NAME;
    console.log(`[Brevo Startup Check] BREVO_API_KEY present: ${!!key}`);
    const checkUnicode = (name, value) => {
      if (value) {
        console.log(`[Brevo Startup Check] ${name} length: ${value.length}`);
        console.log(`[Brevo Startup Check] ${name} First character code point: ${value.charCodeAt(0)}`);
        const hiddenChars = value.match(/[^\x20-\x7E]/g);
        if (hiddenChars) {
          console.warn(`[Brevo Startup Check] WARNING: ${name} contains non-printable/hidden unicode characters:`, hiddenChars.map((c) => c.charCodeAt(0)));
        }
      }
    };
    checkUnicode("BREVO_API_KEY", key);
    console.log(`[Brevo Startup Check] FROM_EMAIL: ${fromEmail}`);
    checkUnicode("FROM_EMAIL", fromEmail);
    console.log(`[Brevo Startup Check] FROM_NAME: ${fromName}`);
    checkUnicode("FROM_NAME", fromName);
  };
  debugBrevo();
  app.use((0, import_cors.default)());
  app.use((req, res, next) => {
    console.log(`[Express] incoming request: ${req.method} ${req.url}`);
    next();
  });
  app.use(import_express.default.json({ limit: "50mb" }));
  app.use(import_express.default.urlencoded({ limit: "50mb", extended: true }));
  app.use((0, import_cookie_parser.default)());
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", stage: process.env.NODE_ENV || "development" });
  });
  const otpRateLimit = /* @__PURE__ */ new Map();
  let dailyOtpCount = 0;
  let lastOtpResetDate = (/* @__PURE__ */ new Date()).toDateString();
  app.post("/api/auth/check-username", async (req, res) => {
    console.log(`[Auth API] /check-username called with body:`, req.body);
    try {
      const { username } = req.body;
      if (!username || !/^[a-z0-9_.]{3,20}$/.test(username)) {
        console.log(`[Auth API] Username ${username} format invalid`);
        return res.json({ available: false, error: "Invalid format" });
      }
      const { isSafeWord: isSafeWord2 } = await Promise.resolve().then(() => (init_moderation(), moderation_exports));
      if (!isSafeWord2(username)) {
        console.log(`[Auth API] Username ${username} failed safety check`);
        return res.json({ available: false, error: "This username is unavailable." });
      }
      if (!firebaseAdminApp) {
        console.error(`[Auth API] Firebase admin not configured`);
        return res.status(500).json({ error: "Firebase not configured" });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      console.log(`[Auth API] Checking availability of username: ${username}`);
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
  app.post("/api/auth/request-otp", async (req, res) => {
    try {
      const { email, isSignup } = req.body;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "Invalid email address provided." });
      }
      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const { password } = req.body;
      if (isSignup) {
        const existingEmail = await adminDb.collection("users").where("email", "==", email).limit(1).get();
        if (!existingEmail.empty) {
          const userData = existingEmail.docs[0].data();
          if (userData.passwordHash && password) {
            const bcrypt2 = require("bcryptjs");
            const isMatch = await bcrypt2.compare(password, userData.passwordHash);
            if (isMatch) {
              const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
              const customToken = await adminAuth.createCustomToken(userData.uid);
              return res.json({ success: true, customToken });
            } else {
              return res.status(400).json({ error: "This email is already registered with a different password. Please log in instead." });
            }
          }
          return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        }
        try {
          const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
          await adminAuth.getUserByEmail(email);
          return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        } catch (e) {
          if (e.code !== "auth/user-not-found") {
            console.error("Auth check error:", e);
          }
        }
      }
      const currentDate = (/* @__PURE__ */ new Date()).toDateString();
      if (currentDate !== lastOtpResetDate) {
        dailyOtpCount = 0;
        lastOtpResetDate = currentDate;
      }
      if (dailyOtpCount >= 300) {
        return res.status(429).json({ error: "login time out" });
      }
      const now = Date.now();
      const lastRequest = otpRateLimit.get(email);
      if (lastRequest && now - lastRequest < 6e4) {
        return res.status(429).json({ error: "Please wait 60 seconds before requesting another OTP." });
      }
      otpRateLimit.set(email, now);
      const otp = import_crypto.default.randomInt(1e5, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1e3);
      await adminDb.collection("otps").doc(email).set({
        otp,
        expiresAt,
        attempts: 0
      });
      const stripUnicode = (str) => {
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
          subject,
          htmlContent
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
    } catch (err) {
      console.error("[OTP Request Error] Fatal Exception in /api/auth/request-otp:", err);
      return res.status(500).json({
        error: `Exception during OTP request: ${err?.message || String(err)}`,
        details: err?.message || String(err),
        stack: err?.stack || "No stack trace"
      });
    }
  });
  app.post("/api/auth/verify-otp", async (req, res) => {
    try {
      const { email, otp, isSignup, username, password } = req.body;
      if (!email || !otp) {
        return res.status(400).json({ error: "Email and OTP are required." });
      }
      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      const otpRef = adminDb.collection("otps").doc(email);
      const otpDoc = await otpRef.get();
      if (!otpDoc.exists) {
        return res.status(400).json({ error: "No pending OTP found for this email. Please request a new one." });
      }
      const otpData = otpDoc.data();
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
      let uid;
      if (isSignup) {
        if (!username || !password) {
          return res.status(400).json({ error: "Username and password are required for signup." });
        }
        const existingEmail = await adminDb.collection("users").where("email", "==", email).limit(1).get();
        if (!existingEmail.empty) {
          return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        }
        try {
          await adminAuth.getUserByEmail(email);
          return res.status(400).json({ error: "This email is already registered. Please log in instead." });
        } catch (e) {
          if (e.code !== "auth/user-not-found") throw e;
        }
        const usernameRef = adminDb.collection("usernames").doc(username);
        const usernameSnap = await usernameRef.get();
        if (usernameSnap.exists) {
          return res.status(400).json({ error: "Username already taken." });
        }
        const newUser = await adminAuth.createUser({ email, password });
        uid = newUser.uid;
        try {
          const salt = await import_bcryptjs.default.genSalt(10);
          const passwordHash = await import_bcryptjs.default.hash(password, salt);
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
              createdAt: import_firestore.FieldValue.serverTimestamp(),
              updatedAt: import_firestore.FieldValue.serverTimestamp(),
              lastLoginAt: import_firestore.FieldValue.serverTimestamp(),
              accountStatus: "active",
              hasSetCustomUsername: true,
              fcmToken: null,
              fcmTokenUpdatedAt: null,
              loginProvider: "password",
              appVersion: req.body.appVersion || "unknown",
              platform: req.body.platform || "web"
            });
          });
        } catch (txnErr) {
          await adminAuth.deleteUser(uid);
          return res.status(400).json({ error: "Username already taken." });
        }
      } else {
        return res.status(400).json({ error: "Invalid flow." });
      }
      const customToken = await adminAuth.createCustomToken(uid);
      await otpRef.delete();
      otpRateLimit.delete(email);
      return res.json({ success: true, customToken });
    } catch (err) {
      console.error("[OTP Verify Error]", err);
      return res.status(500).json({ error: "Internal server error while verifying OTP." });
    }
  });
  app.post("/api/auth/login", async (req, res) => {
    try {
      console.log(`[Login] Request received`);
      const { identifier, password } = req.body;
      if (!identifier || !password) {
        console.log(`[Login] Missing identifier or password`);
        return res.status(400).json({ error: "Email/Username and password are required." });
      }
      console.log(`[Login] Attempting login for identifier: ${identifier}`);
      if (!firebaseAdminApp) {
        console.log(`[Login] Firebase Admin not configured`);
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      let userDocSnap;
      let uid;
      if (identifier.includes("@")) {
        console.log(`[Login] Searching by email: ${identifier}`);
        const usersByEmail = await adminDb.collection("users").where("email", "==", identifier).get();
        if (usersByEmail.empty) {
          console.log(`[Login] No account found with email: ${identifier}`);
          return res.status(404).json({ error: "No account found with this email" });
        }
        userDocSnap = usersByEmail.docs[0];
      } else {
        console.log(`[Login] Searching by username: ${identifier.toLowerCase()}`);
        const usersByUsername = await adminDb.collection("users").where("username", "==", identifier.toLowerCase()).limit(1).get();
        if (usersByUsername.empty) {
          console.log(`[Login] No account found with username: ${identifier.toLowerCase()}`);
          return res.status(404).json({ error: "No username found" });
        }
        userDocSnap = usersByUsername.docs[0];
      }
      if (!userDocSnap) {
        console.log(`[Login] userDocSnap is null`);
        return res.status(404).json({ error: "User not found." });
      }
      const userData = userDocSnap.data();
      uid = userData.uid;
      console.log(`[Login] User found in users collection with UID: ${uid}`);
      if (!userData.passwordHash) {
        console.log(`[Login] No passwordHash in user document for UID: ${uid}`);
        return res.status(401).json({ error: "Incorrect password." });
      }
      const isMatch = await import_bcryptjs.default.compare(password, userData.passwordHash);
      if (!isMatch) {
        console.log(`[Login] Password mismatch for UID: ${uid}`);
        return res.status(401).json({ error: "Incorrect password." });
      }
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
      }
      await adminDb.collection("users").doc(uid).update({
        lastLoginAt: import_firestore.FieldValue.serverTimestamp()
      });
      const customToken = await adminAuth.createCustomToken(uid);
      return res.json({ success: true, customToken, isAdmin, isSuperAdmin });
    } catch (err) {
      console.error("[Login Error] Stack Trace:\n", err.stack || err);
      return res.status(500).json({ error: err.stack || err.message || "Internal server error during login." });
    }
  });
  app.post("/api/auth/forgot-password/request", async (req, res) => {
    try {
      const { identifier } = req.body;
      if (!identifier) {
        return res.status(400).json({ error: "Email or username is required." });
      }
      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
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
      const now = Date.now();
      const lastRequest = otpRateLimit.get(email);
      if (lastRequest && now - lastRequest < 6e4) {
        return res.status(429).json({ error: "Please wait 60 seconds before requesting another OTP." });
      }
      otpRateLimit.set(email, now);
      const otp = import_crypto.default.randomInt(1e5, 999999).toString();
      const expiresAt = new Date(now + 10 * 60 * 1e3);
      await adminDb.collection("otps").doc(email).set({
        otp,
        expiresAt,
        attempts: 0,
        targetUid
        // Save which account is being recovered
      });
      const stripUnicode = (str) => {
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
          subject,
          htmlContent
        })
      });
      if (!emailResponse.ok) {
        const errData = await emailResponse.text();
        console.error(`[Brevo API Error] Status: ${emailResponse.status}, Response: ${errData}`);
        otpRateLimit.delete(email);
        return res.status(500).json({ error: "Failed to send OTP email." });
      }
      return res.json({ success: true, message: "Login code sent to your registered email address.", emailHint: email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => {
        return gp2 + gp3.replace(/./g, "*");
      }) });
    } catch (err) {
      console.error("[OTP Request Error]:", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });
  app.post("/api/auth/forgot-password/verify", async (req, res) => {
    try {
      const { identifier, otp } = req.body;
      if (!identifier || !otp) {
        return res.status(400).json({ error: "Identifier and OTP are required." });
      }
      if (!firebaseAdminApp) {
        return res.status(500).json({ error: "Firebase Admin is not configured." });
      }
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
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
      const otpData = otpDoc.data();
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
      await adminDb.collection("users").doc(uid).update({
        lastLoginAt: import_firestore.FieldValue.serverTimestamp()
      });
      const customToken = await adminAuth.createCustomToken(uid);
      return res.json({ success: true, customToken });
    } catch (err) {
      console.error("[Verify Error]:", err);
      return res.status(500).json({ error: "Internal server error." });
    }
  });
  app.post("/api/auth/set-username", async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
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
      if (!/^[a-z0-9_.]{3,20}$/.test(username)) {
        return res.status(400).json({ error: "Username must be 3-20 characters long and can only contain lowercase letters, numbers, underscores, and dots." });
      }
      const { isSafeWord: isSafeWord2 } = await Promise.resolve().then(() => (init_moderation(), moderation_exports));
      if (!isSafeWord2(username)) {
        return res.status(400).json({ error: "This username is unavailable." });
      }
      const uid = decodedToken.uid;
      const userRef = adminDb.collection("users").doc(uid);
      await adminDb.runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (userDoc.exists && userDoc.data()?.username) {
          throw new Error("ALREADY_SET");
        }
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
          createdAt: import_firestore.FieldValue.serverTimestamp(),
          updatedAt: import_firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      });
      return res.json({ success: true, message: "Username set successfully." });
    } catch (err) {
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
  app.get("/api/config", (req, res) => {
    res.json({
      cloudinaryCloudName: process.env.VITE_CLOUDINARY_CLOUD_NAME || "",
      cloudinaryUploadPreset: process.env.VITE_CLOUDINARY_UPLOAD_PRESET || ""
    });
  });
  app.post("/api/upload-to-cloudinary", async (req, res) => {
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
      formData.append("filename_override", `sumora_upload_${Date.now()}.jpg`);
      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: formData.toString()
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
        } catch (_) {
        }
        return res.status(cloudinaryResponse.status).json({ error: errorMsg });
      }
      const data = await cloudinaryResponse.json();
      if (!data.secure_url) {
        return res.status(500).json({ error: "Cloudinary upload did not return a secure URL." });
      }
      return res.json({ secure_url: data.secure_url });
    } catch (err) {
      console.error("[Cloudinary Server Proxy Fatal Error]", err);
      return res.status(500).json({ error: err.message || "Internal server error during upload." });
    }
  });
  const verifyAdmin = async (req, res, next) => {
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
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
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
        if (decodedToken.email && decodedToken.email.toLowerCase() === "harivant77@gmail.com" && uid === "FP5vy26AfgV3KXw3VP4C9SN98km2") {
          console.log(`[Verify Admin] Auto-granting Super Admin to creator: ${decodedToken.email}`);
          await adminDocRef.set({
            role: "admin",
            isActive: true,
            isSuperAdmin: true,
            email: decodedToken.email,
            createdAt: (/* @__PURE__ */ new Date()).toISOString()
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
    } catch (err) {
      console.error("[Verify Admin] Error verifying token or reading Firestore:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
    }
  };
  app.post("/api/auth/verify-admin", verifyAdmin, (req, res) => {
    res.json({ isAdmin: true, isSuperAdmin: req.adminData?.isSuperAdmin === true });
  });
  app.post("/api/send-notification", verifyAdmin, async (req, res) => {
    const { title, message, imageUrl, postId } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: "Notification title and message are required." });
    }
    const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
    const adminMessaging = (0, import_messaging.getMessaging)(firebaseAdminApp);
    try {
      await adminDb.collection("notifications").add({
        title: String(title).trim(),
        message: String(message).trim(),
        imageUrl: imageUrl ? String(imageUrl).trim() : null,
        postId: postId ? String(postId).trim() : null,
        createdAt: import_firestore.FieldValue.serverTimestamp()
      });
      const activeTokens = [];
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
      const uniqueTokens = [...new Set(activeTokens.filter((t) => t.length > 10))];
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
            imageUrl: imageUrl ? String(imageUrl).trim() : void 0
          },
          data: {
            postId: postId ? String(postId).trim() : "",
            click_action: "FLUTTER_NOTIFICATION_CLICK"
          }
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
        const failedTokens = response.responses.map((resp, idx) => !resp.success ? tokenBatch[idx] : null).filter(Boolean);
        if (failedTokens.length > 0) {
          for (const deadToken of failedTokens) {
            const querySnap = await adminDb.collection("users").where("fcmToken", "==", deadToken).get();
            for (const docSnap of querySnap.docs) {
              await adminDb.collection("users").doc(docSnap.id).update({ fcmToken: null });
            }
            await adminDb.collection("fcm_tokens").doc(deadToken).delete();
          }
        }
      }
      return res.json({ success: true, successCount, failureCount, totalTokensAttempted: uniqueTokens.length });
    } catch (e) {
      return res.status(500).json({ error: "FCM Multicast delivery failed.", details: e.message });
    }
  });
  app.post("/api/admin/approve-upload", verifyAdmin, async (req, res) => {
    try {
      const { uploadId } = req.body;
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const uploadRef = adminDb.collection("upload_queue").doc(uploadId);
      const uploadSnap = await uploadRef.get();
      if (!uploadSnap.exists) return res.status(404).json({ error: "Upload not found" });
      const upload = uploadSnap.data();
      const newPostData = {
        imageUrl: upload.imageUrl || "",
        thumbnailUrl: upload.thumbnailUrl || upload.imageUrl || "",
        title: upload.title || "Untitled Post",
        caption: upload.description || upload.caption || "",
        category: upload.category || "All",
        tags: upload.tags || [],
        likesCount: 0,
        comments: [],
        aspectRatio: upload.aspectRatio || "aspect-[3/4]",
        moderationStatus: "safe",
        createdAt: import_firestore.FieldValue.serverTimestamp(),
        author: {
          name: upload.authorName || upload.author && upload.author.name || "Sumora Creator",
          avatar: upload.author && upload.author.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop",
          uid: upload.uid || upload.author && upload.author.uid || ""
        }
      };
      await adminDb.runTransaction(async (transaction) => {
        const postsRef = adminDb.collection("posts").doc();
        transaction.set(postsRef, newPostData);
        transaction.delete(uploadRef);
      });
      return res.json({ success: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });
  app.post("/api/admin/reject-upload", verifyAdmin, async (req, res) => {
    try {
      const { uploadId } = req.body;
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      await adminDb.collection("upload_queue").doc(uploadId).delete();
      return res.json({ success: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });
  app.post("/api/admin/delete-pin", verifyAdmin, async (req, res) => {
    try {
      const { pinId } = req.body;
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      await adminDb.collection("posts").doc(pinId).delete();
      await adminDb.collection("deleted_pins").doc(pinId).set({
        deletedAt: import_firestore.FieldValue.serverTimestamp(),
        deletedBy: req.user.uid
      });
      return res.json({ success: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });
  app.post("/api/admin/create-pin", verifyAdmin, async (req, res) => {
    try {
      const { newPin } = req.body;
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      if (newPin.category && newPin.category !== "All") {
        const categoryId = newPin.category.trim();
        const categoryRef = adminDb.collection("categories").doc(categoryId);
        const catSnap = await categoryRef.get();
        if (!catSnap.exists) {
          await categoryRef.set({ name: categoryId, createdAt: import_firestore.FieldValue.serverTimestamp() });
        }
      }
      const postData = {
        imageUrl: newPin.imageUrl || "",
        thumbnailUrl: newPin.thumbnailUrl || newPin.imageUrl || "",
        title: newPin.title || "Untitled Post",
        caption: newPin.description || "",
        category: newPin.category || "All",
        tags: newPin.tags || [],
        author: {
          name: newPin.author?.name || "Sumora Creator",
          avatar: newPin.author?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop",
          email: newPin.author?.email || ""
        },
        likesCount: 0,
        comments: [],
        aspectRatio: newPin.aspectRatio || "aspect-[3/4]",
        moderationStatus: "safe",
        createdAt: import_firestore.FieldValue.serverTimestamp()
      };
      const docRef = await adminDb.collection("posts").add(postData);
      return res.json({ success: true, id: docRef.id });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });
  app.post("/api/admin/delete-user", verifyAdmin, async (req, res) => {
    try {
      const { uid } = req.body;
      if (req.adminData?.isSuperAdmin !== true) {
        return res.status(403).json({ error: "Forbidden: Super Admin only." });
      }
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      try {
        await adminAuth.deleteUser(uid);
      } catch (e) {
      }
      await adminDb.collection("users").doc(uid).delete();
      return res.json({ success: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });
  app.post("/api/submit-upload", async (req, res) => {
    if (!firebaseAdminApp) {
      return res.status(500).json({ error: "Firebase Admin is not configured on this container host." });
    }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication failed: Missing or malformed Authorization header." });
    }
    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Authentication failed: Invalid token format." });
    }
    const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
    const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
    let uid = "";
    let decodedToken = null;
    try {
      decodedToken = await adminAuth.verifyIdToken(idToken);
      uid = decodedToken.uid;
    } catch (err) {
      console.error("[Submit Upload API] verifyIdToken failed:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or has expired." });
    }
    try {
      const { imageUrl, thumbnailUrl, title, description, tags, category } = req.body;
      const trimmedTitle = (title || "").trim();
      if (!trimmedTitle) {
        return res.status(400).json({ error: "Upload rejected: Title is required and cannot be empty or contain only spaces." });
      }
      let rawTags = [];
      if (Array.isArray(tags)) {
        rawTags = tags;
      } else if (typeof tags === "string") {
        rawTags = tags.split(",").map((t) => t.trim());
      }
      const cleanRawTags = rawTags.map((t) => (t || "").trim()).filter((t) => t.length > 0);
      if (cleanRawTags.length < 2) {
        return res.status(400).json({ error: "Upload rejected: Less than 2 tags provided. At least 2 tags are required." });
      }
      if (cleanRawTags.length > 10) {
        return res.status(400).json({ error: "Upload rejected: More than 10 tags provided. A maximum of 10 tags are allowed." });
      }
      const normalizeTagName = (tag) => {
        const trimmed = tag.trim().replace(/\s+/g, " ");
        const lower = trimmed.toLowerCase();
        let displayName = trimmed;
        if (lower === "bmw") {
          displayName = "BMW";
        } else {
          displayName = trimmed.split(" ").map((word) => {
            if (word.length <= 4 && word === word.toUpperCase() && /^[A-Z0-9]+$/.test(word)) {
              return word;
            }
            if (word.toLowerCase() === "bmw") {
              return "BMW";
            }
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
          }).join(" ");
        }
        return {
          normalizedName: lower,
          // exact match search key
          name: displayName
          // pretty formatted display name
        };
      };
      const tagMap = /* @__PURE__ */ new Map();
      for (const rawTag of cleanRawTags) {
        const { normalizedName, name } = normalizeTagName(rawTag);
        if (!tagMap.has(normalizedName)) {
          tagMap.set(normalizedName, name);
        }
      }
      if (tagMap.size < 2) {
        return res.status(400).json({ error: "Upload rejected: Less than 2 unique tags provided after duplicate removal." });
      }
      const uniqueNormalizedNames = Array.from(tagMap.keys());
      const prettyTagsList = Array.from(tagMap.values());
      await adminDb.runTransaction(async (transaction) => {
        const tagRefs = uniqueNormalizedNames.map(
          (normName) => adminDb.collection("tags").doc(normName)
        );
        const tagSnaps = await Promise.all(tagRefs.map((ref) => transaction.get(ref)));
        for (let i = 0; i < tagRefs.length; i++) {
          const ref = tagRefs[i];
          const snap = tagSnaps[i];
          const normName = uniqueNormalizedNames[i];
          const prettyName = tagMap.get(normName);
          if (snap.exists) {
            const currentCount = snap.data()?.count || 0;
            transaction.update(ref, {
              count: currentCount + 1,
              updatedAt: import_firestore.FieldValue.serverTimestamp()
            });
          } else {
            transaction.set(ref, {
              name: prettyName,
              normalizedName: normName,
              count: 1,
              createdAt: import_firestore.FieldValue.serverTimestamp(),
              updatedAt: import_firestore.FieldValue.serverTimestamp()
            });
          }
        }
      });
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
      const queueData = {
        imageUrl,
        thumbnailUrl: thumbnailUrl || imageUrl,
        title: trimmedTitle,
        description: (description || "").trim() || "No description provided.",
        tags: prettyTagsList,
        uid,
        authorName,
        moderationStatus: "pending",
        category: category || "Spiritual",
        createdAt: import_firestore.FieldValue.serverTimestamp()
      };
      const docRef = await adminDb.collection("upload_queue").add(queueData);
      console.log(`[Submit Upload API] Successfully created upload queue entry: ${docRef.id} with tags: ${prettyTagsList.join(", ")}`);
      return res.json({
        success: true,
        message: "Upload successfully validated and submitted for review.",
        docId: docRef.id,
        tags: prettyTagsList
      });
    } catch (err) {
      console.error("[Submit Upload API] Fatal internal server error:", err);
      return res.status(500).json({ error: "Internal server error during upload submission and validation.", details: err?.message });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Fullstack Server] Running on http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
    console.log("[Environment Keys]:", Object.keys(process.env).filter((key) => !key.includes("SECRET") && !key.includes("KEY") && !key.includes("PASSWORD")));
    console.log("[Environment Firebase Keys]:", Object.keys(process.env).filter((key) => key.toLowerCase().includes("firebase") || key.toLowerCase().includes("google") || key.toLowerCase().includes("credential")));
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
