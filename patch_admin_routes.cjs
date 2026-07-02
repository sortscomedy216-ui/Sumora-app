const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

// Replace /api/send-notification with verifyAdmin version
const sendNotifStart = `  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS\n  app.post("/api/send-notification", async (req, res): Promise<any> => {`;
const sendNotifReplacement = `  // PRODUCTION SECURE ENDPOINT TO SEND PUSH NOTIFICATIONS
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
  });`;

// We need to cut out the old send-notification completely.
// It spans from `app.post("/api/send-notification"` to the end of the route.
const startIdx = code.indexOf(sendNotifStart);
if (startIdx !== -1) {
   let endIdx = code.indexOf('  // PROFESSIONAL BACKEND-ONLY UPLOAD VALIDATION', startIdx);
   if (endIdx !== -1) {
      const before = code.substring(0, startIdx);
      const after = code.substring(endIdx);
      code = before + sendNotifReplacement + '\n\n' + after;
   }
}

// Add the other admin endpoints!
const otherAdminEndpoints = `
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
`;

code = code.replace('  // PROFESSIONAL BACKEND-ONLY UPLOAD VALIDATION', otherAdminEndpoints + '\n  // PROFESSIONAL BACKEND-ONLY UPLOAD VALIDATION');

fs.writeFileSync('server.ts', code);
console.log("Patched admin API routes");
