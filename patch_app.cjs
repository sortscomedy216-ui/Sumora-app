const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Replace admin snapshot
const adminSnapTarget = `              // Set up dynamic real-time admin sync
              const docRef = doc(db, 'admins', firebaseUser.uid);
              unsubscribeAdmin = onSnapshot(docRef, (docSnap) => {
                const exists = docSnap.exists();
                const dData = exists ? docSnap.data() : null;
                const rValue = dData?.role || 'none';
                const isAdminValue = exists && rValue === 'admin';

                console.log("[ADMIN_AUDIT] Real-time admin observer evaluation update:");
                console.log("AUTH_UID=" + firebaseUser.uid);
                console.log("ADMIN_DOC_PATH=admins/" + firebaseUser.uid);
                console.log("DOC_EXISTS=" + exists);
                console.log("ROLE_VALUE=" + rValue);
                console.log("IS_ADMIN_RESULT=" + isAdminValue);

                setCurrentUser(prev => {
                  if (prev && prev.uid === firebaseUser.uid) {
                    return { ...prev, isAdmin: isAdminValue };
                  }
                  return prev;
                });
              }, (snapErr) => {
                console.warn("Real-time admin subscription failed:", snapErr.message);
              });`;

const adminSnapReplace = `              // Verify Admin Access via secure backend API
              firebaseUser.getIdToken().then(async (token) => {
                 try {
                    const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/auth/verify-admin\`, {
                       method: 'POST',
                       headers: { 'Authorization': \`Bearer \${token}\` }
                    });
                    if (res.ok) {
                       const data = await res.json();
                       setCurrentUser(prev => {
                         if (prev && prev.uid === firebaseUser.uid) {
                           return { ...prev, isAdmin: data.isAdmin, isSuperAdmin: data.isSuperAdmin };
                         }
                         return prev;
                       });
                    }
                 } catch (err) {
                    console.error("Admin verification failed:", err);
                 }
              });`;

code = code.replace(adminSnapTarget, adminSnapReplace);

// Replace login user admin check
const handleLoginTarget = `        const docRef = doc(db, 'admins', user.uid);
        const docSnap = await getDoc(docRef);
        const exists = docSnap.exists();
        const dData = exists ? docSnap.data() : null;
        const rValue = dData?.role || 'none';

        if (exists && rValue === 'admin') {
          isAdminValue = true;
        }

        console.log("[ADMIN_AUDIT] Custom login handler evaluation:");
        console.log("AUTH_UID=" + user.uid);
        console.log("ADMIN_DOC_PATH=admins/" + user.uid);
        console.log("DOC_EXISTS=" + exists);
        console.log("ROLE_VALUE=" + rValue);
        console.log("IS_ADMIN_RESULT=" + isAdminValue);
      } catch (err: any) {
        console.log('Firestore user/admin login configuration check bypassed silently for uid:', user.uid, err?.message);
        console.log("[ADMIN_AUDIT] Error during custom login handler evaluation:");
        console.log("AUTH_UID=" + user.uid);
        console.log("ADMIN_DOC_PATH=admins/" + user.uid);
        console.log("DOC_EXISTS=false");
        console.log("ROLE_VALUE=none");
        console.log("IS_ADMIN_RESULT=" + isAdminValue);
      }`;

const handleLoginReplace = `      } catch (err: any) {
        console.error('Firestore user login configuration check failed:', err?.message);
      }`;
code = code.replace(handleLoginTarget, handleLoginReplace);

// Replace handleDeletePin to use backend
const handleDeleteTarget = `    if (isRealFirebase && db) {
      try {
        // Delete from 'posts' collection
        const docRef = doc(db, 'posts', pinId);
        await deleteDoc(docRef);
        console.log(\`Successfully deleted post \${pinId} from Firestore 'posts' collection\`);
        
        // Let's also record this pin ID in a general 'deleted_pins' collection so other clients / admin syncs can filter it out
        try {
          const deleteRecordRef = doc(db, 'deleted_pins', pinId);
          await setDoc(deleteRecordRef, {
            deletedAt: serverTimestamp(),
            deletedBy: currentUser?.uid || 'unknown'
          });
          console.log(\`Recorded deletion receipt for pin \${pinId} on Firestore\`);
        } catch (recErr) {
          console.warn("Failed to write Firestore delete receipt (non-fatal):", recErr);
        }
      } catch (err: any) {
        console.error("Firestore delete failed. Reverting local changes. Error:", err);
        
        // Rollback
        setPins(originalPins);
        setDeletedPinIds(originalDeletedPinIds);
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
        
        alert("Failed to delete pin from server. Please try again.");
      }
    }`;

const handleDeleteReplace = `    if (isRealFirebase && db && currentUser) {
      try {
        const { auth } = await import('./firebase');
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/admin/delete-pin\`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
           body: JSON.stringify({ pinId })
        });
        if (!res.ok) throw new Error("API failed");
        console.log(\`Successfully deleted post \${pinId} from backend\`);
      } catch (err: any) {
        console.error("Firestore delete failed. Reverting local changes. Error:", err);
        
        // Rollback
        setPins(originalPins);
        setDeletedPinIds(originalDeletedPinIds);
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
        
        alert("Failed to delete pin from server. Please try again.");
      }
    }`;
code = code.replace(handleDeleteTarget, handleDeleteReplace);


// Replace handleAddPin to use backend
const handleAddPinTarget = `        // Ensure category exists or add to 'categories' collection dynamically first!
        if (newPin.category && newPin.category !== 'All') {
          const categoryId = newPin.category.trim();
          const categoryRef = doc(db, 'categories', categoryId);
          const catSnap = await getDoc(categoryRef);
          if (!catSnap.exists()) {
            await setDoc(categoryRef, {
              name: categoryId,
              createdAt: serverTimestamp()
            });
            console.log("Category Created - doc added to categories:", categoryId);
          }
        }

        const postData = {
          imageUrl: newPin.imageUrl || '',
          thumbnailUrl: newPin.thumbnailUrl || getCloudinaryThumbnailUrl(newPin.imageUrl || ''),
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
          createdAt: serverTimestamp()
        };

        const docRef = await addDoc(collection(db, 'posts'), postData);
        console.log("Post Created - doc added to posts with ID:", docRef.id);
        const addedCard: Pin = {
          id: docRef.id,
          title: newPin.title,
          description: newPin.description,
          imageUrl: newPin.imageUrl,
          thumbnailUrl: newPin.thumbnailUrl || getCloudinaryThumbnailUrl(newPin.imageUrl || ''),
          category: newPin.category,
          tags: newPin.tags,
          likesCount: 0,
          comments: [],
          author: newPin.author,
          aspectRatio: newPin.aspectRatio || 'aspect-[3/4]'
        };
        setPins(prev => [addedCard, ...prev]);`;

const handleAddPinReplace = `        const { auth } = await import('./firebase');
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/admin/create-pin\`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
           body: JSON.stringify({ newPin })
        });
        if (!res.ok) throw new Error("API failed");
        const data = await res.json();
        
        console.log("Post Created - doc added to posts with ID:", data.id);
        const addedCard: Pin = {
          id: data.id,
          title: newPin.title,
          description: newPin.description,
          imageUrl: newPin.imageUrl,
          thumbnailUrl: newPin.thumbnailUrl || getCloudinaryThumbnailUrl(newPin.imageUrl || ''),
          category: newPin.category,
          tags: newPin.tags,
          likesCount: 0,
          comments: [],
          author: newPin.author,
          aspectRatio: newPin.aspectRatio || 'aspect-[3/4]'
        };
        setPins(prev => [addedCard, ...prev]);`;
code = code.replace(handleAddPinTarget, handleAddPinReplace);


fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx for admin checks");
