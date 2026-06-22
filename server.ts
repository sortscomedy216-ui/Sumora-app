import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { initializeApp, getApps, getApp, App } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";

// Resolve directories for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin SDK using modern modular patterns
let firebaseAdminApp: App | null = null;
try {
  if (getApps().length === 0) {
    firebaseAdminApp = initializeApp();
    console.log("[Firebase Admin] Successfully initialized with Application Default Credentials.");
  } else {
    firebaseAdminApp = getApp();
  }
} catch (err: any) {
  console.warn("[Firebase Admin] Failed default initialization, attempting project fallback:", err?.message);
  try {
    firebaseAdminApp = initializeApp({
      projectId: process.env.VITE_FIREBASE_PROJECT_ID || "in-vedoworld-sumora"
    });
    console.log("[Firebase Admin] Initialized fallback using Project ID.");
  } catch (fallbackErr: any) {
    console.error("[Firebase Admin] Fatal: Failed all Admin SDK initialization options:", fallbackErr?.message);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Global parse middlewares
  app.use(express.json());

  // HEALTH CHECK
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", stage: process.env.NODE_ENV || "development" });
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

      // 2. Decode the ID Token using Admin SDK
      const decodedToken = await adminAuth.verifyIdToken(idToken);
      const uid = decodedToken.uid;
      console.log(`[Admin Push API] Authenticated caller (UID: ${uid})`);

      // 3. SECURE ROLE AUDIT: Check if this user resides in Firestore 'admins/{uid}'
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();

      if (!adminDocSnap.exists || adminDocSnap.data()?.role !== "admin") {
        console.warn(`[Forbidden Access] User (UID: ${uid}) attempted to access administrative push console without role credentials.`);
        return res.status(403).json({ error: "Forbidden: Administrative credentials required." });
      }

      console.log(`[Admin Push API] Admin credentials confirmed for user: ${decodedToken.email || uid}`);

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
        return res.json({
          success: true,
          message: "No registered recipient FCM tokens found in Firestore collections. Service was not contacted.",
          sentCount: 0,
          totalCount: 0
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
  });
}

startServer();
