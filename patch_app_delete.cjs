const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

const targetDeleteStr = `    if (isRealFirebase && db) {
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
        
        // Rollback local states
        setPins(originalPins);
        setDeletedPinIds(originalDeletedPinIds);
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
        
        alert("Failed to delete pin from server. Please try again.");
      }
    }`;

const replaceDeleteStr = `    if (isRealFirebase && db && currentUser) {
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
        console.error("Backend delete failed. Reverting local changes. Error:", err);
        
        // Rollback local states
        setPins(originalPins);
        setDeletedPinIds(originalDeletedPinIds);
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
        
        alert("Failed to delete pin from server. Please try again.");
      }
    }`;

code = code.replace(targetDeleteStr, replaceDeleteStr);


const targetAddStr = `        // Ensure category exists or add to 'categories' collection dynamically first!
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

const replaceAddStr = `        const { auth } = await import('./firebase');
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
code = code.replace(targetAddStr, replaceAddStr);

fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx delete and add pin");
