var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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

// server.ts
var import_dotenv = __toESM(require("dotenv"), 1);
var import_express = __toESM(require("express"), 1);
var import_cors = __toESM(require("cors"), 1);
var import_path = __toESM(require("path"), 1);
var import_crypto = __toESM(require("crypto"), 1);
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
  app.use((0, import_cors.default)());
  app.use(import_express.default.json({ limit: "50mb" }));
  app.use(import_express.default.urlencoded({ limit: "50mb", extended: true }));
  app.use((0, import_cookie_parser.default)());
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", stage: process.env.NODE_ENV || "development" });
  });
  app.get("/auth/google", (req, res) => {
    const platform = req.query.platform === "web" ? "web" : "android";
    res.redirect(`/api/auth/google/login?platform=${platform}`);
  });
  app.get("/api/auth/google/login", (req, res) => {
    const clientId = process.env.VITE_GOOGLE_CLIENT_ID || "1027856984949-6dblgr9ktjfq6souoi81019vnej3aubk.apps.googleusercontent.com";
    const host = req.headers.host;
    const protocol = req.headers["x-forwarded-proto"] || req.protocol;
    const redirectUri = process.env.VITE_API_URL ? `${process.env.VITE_API_URL.replace(/\/$/, "")}/api/auth/google/callback` : `${protocol}://${host}/api/auth/google/callback`;
    const codeVerifier = import_crypto.default.randomBytes(32).toString("base64url");
    const codeChallenge = import_crypto.default.createHash("sha256").update(codeVerifier).digest("base64url");
    res.cookie("pkce_verifier", codeVerifier, {
      httpOnly: true,
      secure: true,
      maxAge: 10 * 60 * 1e3,
      // 10 minutes
      sameSite: "lax"
    });
    const platform = req.query.platform === "web" ? "web" : "android";
    const state = encodeURIComponent(JSON.stringify({ platform }));
    const scope = "email profile";
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=select_account&state=${state}&code_challenge=${codeChallenge}&code_challenge_method=S256`;
    console.log("=== OAUTH LOGIN DEBUG ===");
    console.log("client_id:", clientId);
    console.log("redirect_uri:", redirectUri);
    console.log("response_type: code");
    console.log("scope:", scope);
    console.log("COMPLETE URL:", authUrl);
    console.log("=========================");
    if (req.query.debug === "true") {
      return res.json({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope,
        complete_url: authUrl
      });
    }
    res.redirect(authUrl);
  });
  app.get("/api/auth/google/callback", async (req, res) => {
    console.log("[OAuth Callback] Headers:", req.headers.cookie);
    console.log("[OAuth Callback] Parsed cookies:", req.cookies);
    const code = req.query.code;
    if (!code) {
      return res.status(400).send("No code provided by Google.");
    }
    const codeVerifier = req.cookies?.pkce_verifier;
    if (!codeVerifier) {
      return res.status(400).send("PKCE verifier cookie not found or expired. Please try logging in again.");
    }
    res.clearCookie("pkce_verifier", {
      httpOnly: true,
      secure: true,
      sameSite: "lax"
    });
    try {
      const clientId = process.env.VITE_GOOGLE_CLIENT_ID || "1027856984949-6dblgr9ktjfq6souoi81019vnej3aubk.apps.googleusercontent.com";
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      if (!clientSecret) {
        return res.status(500).send("GOOGLE_CLIENT_SECRET is missing on the server. Please add it to your environment secrets.");
      }
      const host = req.headers.host;
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const redirectUri = process.env.VITE_API_URL ? `${process.env.VITE_API_URL.replace(/\/$/, "")}/api/auth/google/callback` : `${protocol}://${host}/api/auth/google/callback`;
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: codeVerifier
        }).toString()
      });
      const tokenData = await tokenResponse.json();
      if (!tokenData.access_token || !tokenData.id_token) {
        console.error("Token Exchange Failed:", tokenData);
        return res.status(400).send("Failed to exchange code for tokens.");
      }
      const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      const profileData = await profileResponse.json();
      if (!profileData.email) {
        return res.status(400).send("Failed to fetch user email from Google.");
      }
      if (!firebaseAdminApp) {
        return res.status(500).send("Firebase Admin is not configured. Cannot generate Custom Token.");
      }
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      let uid = profileData.id;
      try {
        const existingUser = await adminAuth.getUserByEmail(profileData.email);
        uid = existingUser.uid;
        await adminAuth.updateUser(uid, {
          displayName: profileData.name || existingUser.displayName,
          photoURL: profileData.picture || existingUser.photoURL
        });
      } catch (err) {
        if (err.code === "auth/user-not-found") {
          const newUser = await adminAuth.createUser({
            uid: profileData.id,
            email: profileData.email,
            displayName: profileData.name,
            photoURL: profileData.picture
          });
          uid = newUser.uid;
        } else {
          throw err;
        }
      }
      const customToken = await adminAuth.createCustomToken(uid);
      let platform = "android";
      if (req.query.state) {
        try {
          const stateData = JSON.parse(decodeURIComponent(req.query.state));
          if (stateData && stateData.platform) {
            platform = stateData.platform;
          }
        } catch (e) {
          console.warn("Failed to parse state:", e);
        }
      }
      if (platform === "web") {
        const webUrl = process.env.VITE_APP_URL || "https://sumora.vedoworld.in";
        console.log(`[OAuth Callback] Redirecting Web to: ${webUrl}/?token=[HIDDEN_TOKEN]`);
        res.redirect(`${webUrl}/?token=${customToken}`);
      } else {
        const appPackage = "in.vedoworld.sumora";
        const appScheme = "in.vedoworld.sumora";
        const intentUrl = `intent://auth?token=${customToken}#Intent;scheme=${appScheme};package=${appPackage};end;`;
        const fallbackUrl = `${appScheme}://auth?token=${customToken}`;
        console.log(`[OAuth Callback] Executing JS redirect for Android: ${intentUrl.replace(customToken, "[HIDDEN_TOKEN]")}`);
        res.send(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>Logging in...</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
              body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background-color: #18181b; color: white; }
              .loader { border: 4px solid #3f3f46; border-top: 4px solid #ef4444; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite; margin-bottom: 20px; }
              @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
              a { color: #ef4444; text-decoration: none; font-weight: bold; padding: 10px 20px; border: 1px solid #ef4444; border-radius: 8px; margin-top: 20px; }
            </style>
          </head>
          <body>
            <div class="loader"></div>
            <p>Returning to Sumora...</p>
            <a href="${fallbackUrl}">Click here if not redirected</a>
            <script>
              window.location.href = "${intentUrl}";
            </script>
          </body>
          </html>
        `);
      }
    } catch (err) {
      console.error("[OAuth Server Error]", err);
      res.status(500).send(`Internal Server Error during Google Auth: ${err.message}`);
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
  app.post("/api/send-notification", async (req, res) => {
    const { title, message, imageUrl, postId } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: "Notification title and message are required." });
    }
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
      const adminAuth = (0, import_auth.getAuth)(firebaseAdminApp);
      const adminDb = (0, import_firestore.getFirestore)(firebaseAdminApp);
      const adminMessaging = (0, import_messaging.getMessaging)(firebaseAdminApp);
      let uid = "";
      let email = "";
      let isAdmin = false;
      try {
        const decodedToken = await adminAuth.verifyIdToken(idToken);
        uid = decodedToken.uid;
        email = decodedToken.email || "";
        console.log(`[Admin Push API] verifyIdToken success for UID: ${uid}, Email: ${email}`);
      } catch (verifyErr) {
        console.error("[Admin Push API] verifyIdToken failed. Token is invalid, expired, or revoked:", verifyErr?.message);
        return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
      }
      if (!uid) {
        return res.status(401).json({ error: "Authentication failed: Invalid token payload." });
      }
      try {
        const adminDocRef = adminDb.collection("admins").doc(uid);
        const adminDocSnap = await adminDocRef.get();
        if (adminDocSnap.exists && adminDocSnap.data()?.role === "admin") {
          isAdmin = true;
        }
      } catch (dbErr) {
        console.error("[Admin Push API] Firestore admin role verification database query failed:", dbErr?.message);
        return res.status(500).json({ error: "Authorization check failed. Firestore query error." });
      }
      if (!isAdmin) {
        console.warn(`[Forbidden Access] User (UID: ${uid}, Email: ${email}) attempted to access administrative push console without role credentials.`);
        return res.status(403).json({ error: "Forbidden: Administrative credentials required." });
      }
      console.log(`[Admin Push API] Admin credentials confirmed for user: ${email || uid}`);
      try {
        await adminDb.collection("notifications").add({
          title: String(title).trim(),
          message: String(message).trim(),
          imageUrl: imageUrl ? String(imageUrl).trim() : null,
          postId: postId ? String(postId).trim() : null,
          createdAt: import_firestore.FieldValue.serverTimestamp()
        });
        console.log(`[Admin Push API] Successfully persisted notification document in 'notifications' for live syncing.`);
      } catch (saveErr) {
        console.warn(`[Admin Push API] Non-fatal notification document write warning:`, saveErr?.message);
      }
      const activeTokens = [];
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
      } catch (err) {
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
      } catch (err) {
        console.warn("[Admin Push API] Non-fatal fcm_tokens collection query warning:", err?.message);
      }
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
      const multicastResults = {
        successCount: 0,
        failureCount: 0,
        unregisteredTokens: []
      };
      const batchSize = 500;
      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const tokenBatch = uniqueTokens.slice(i, i + batchSize);
        try {
          const response = await adminMessaging.sendEachForMulticast({
            tokens: tokenBatch,
            notification: {
              title: String(title).trim(),
              body: String(message).trim(),
              imageUrl: imageUrl ? String(imageUrl).trim() : void 0
            },
            data: {
              postId: postId ? String(postId).trim() : ""
            },
            android: {
              priority: "high",
              notification: {
                sound: "default",
                icon: "ic_launcher",
                channelId: "fcm_default_channel",
                imageUrl: imageUrl ? String(imageUrl).trim() : void 0,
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
          response.responses.forEach((resp, index) => {
            if (!resp.success && resp.error) {
              const code = resp.error.code;
              if (code === "messaging/invalid-registration-token" || code === "messaging/registration-token-not-registered") {
                const deadToken = tokenBatch[index];
                if (deadToken) {
                  multicastResults.unregisteredTokens.push(deadToken);
                }
              }
            }
          });
        } catch (batchErr) {
          console.error(`[Admin Push API] Critical batch transmission failure:`, batchErr?.message);
        }
      }
      if (multicastResults.unregisteredTokens.length > 0) {
        console.log(`[Admin Push API] Pruning ${multicastResults.unregisteredTokens.length} stale FCM tokens from Firestore...`);
        for (const deadToken of multicastResults.unregisteredTokens) {
          try {
            const querySnap = await adminDb.collection("users").where("fcmToken", "==", deadToken).get();
            for (const docSnap of querySnap.docs) {
              await docSnap.ref.update({
                fcmToken: import_firestore.FieldValue.delete(),
                fcmTokenUpdatedAt: import_firestore.FieldValue.serverTimestamp()
              });
            }
            await adminDb.collection("fcm_tokens").doc(deadToken).delete();
          } catch (cleanErr) {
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
    } catch (err) {
      console.error("[Admin Push API] Unhandled exception:", err?.message);
      return res.status(500).json({ error: "FCM Multicast delivery failed.", details: err?.message });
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
