const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const adminMiddleware = `
  // Middleware to verify admin access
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
      const decodedToken = await adminAuth.verifyIdToken(idToken);
      const uid = decodedToken.uid;
      
      const adminDocRef = adminDb.collection("admins").doc(uid);
      const adminDocSnap = await adminDocRef.get();
      if (!adminDocSnap.exists) {
        return res.status(403).json({ error: "Forbidden: Not an admin." });
      }
      
      const adminData = adminDocSnap.data();
      if (adminData?.role !== "admin" || adminData?.isActive !== true) {
        return res.status(403).json({ error: "Forbidden: Admin access disabled or revoked." });
      }
      
      req.user = decodedToken;
      req.adminData = adminData;
      next();
    } catch (err: any) {
      console.error("[Verify Admin] Error:", err?.message);
      return res.status(401).json({ error: "Authentication failed: ID Token is invalid or expired." });
    }
  };

  app.post("/api/auth/verify-admin", verifyAdmin, (req: any, res: any) => {
    res.json({ isAdmin: true, isSuperAdmin: req.adminData?.isSuperAdmin === true });
  });
`;

// Insert the middleware before /api/send-notification
code = code.replace('  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS', adminMiddleware + '\n  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS');

fs.writeFileSync('server.ts', code);
console.log("Patched server.ts with verifyAdmin middleware");
