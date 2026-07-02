const fs = require('fs');
let code = fs.readFileSync('src/components/ProfileTab.tsx', 'utf-8');

const approveTarget = `  const handleApproveUpload = async (upload: any) => {
    if (isRealFirebase && db) {
      try {
        const newPostData = {
          imageUrl: upload.imageUrl || '',
          thumbnailUrl: upload.thumbnailUrl || getCloudinaryThumbnailUrl(upload.imageUrl || ''),
          title: upload.title || 'Untitled Post',
          caption: upload.description || upload.caption || '',
          category: upload.category || 'All',
          tags: upload.tags || [],
          likesCount: 0,
          comments: [],
          aspectRatio: upload.aspectRatio || 'aspect-[3/4]',
          moderationStatus: 'safe',
          createdAt: serverTimestamp(),
          author: {
            name: upload.authorName || (upload.author && upload.author.name) || 'Sumora Creator',
            avatar: (upload.author && upload.author.avatar) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
            uid: upload.uid || (upload.author && upload.author.uid) || ''
          }
        };

        const postRef = await addDoc(collection(db, 'posts'), newPostData);
        await deleteDoc(doc(db, 'upload_queue', upload.id));
        setAdminQueue(prev => prev.filter(u => u.id !== upload.id));
        setAdminNotification(\`Approved '\${upload.title || 'Post'}' (\${postRef.id})\`);
      } catch (err) {
        console.error("Failed to approve upload:", err);
        setAdminNotification("Error approving upload. Check console.");
      }
    } else {`;

const approveReplace = `  const handleApproveUpload = async (upload: any) => {
    if (isRealFirebase && db) {
      try {
        const { auth } = await import('../firebase');
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/admin/approve-upload\`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
           body: JSON.stringify({ uploadId: upload.id })
        });
        if (!res.ok) throw new Error("API failed");
        setAdminQueue(prev => prev.filter(u => u.id !== upload.id));
        setAdminNotification(\`Approved '\${upload.title || 'Post'}'\`);
      } catch (err) {
        console.error("Failed to approve upload:", err);
        setAdminNotification("Error approving upload. Check console.");
      }
    } else {`;

code = code.replace(approveTarget, approveReplace);

const rejectTarget = `  const handleRejectUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        await deleteDoc(doc(db, 'upload_queue', uploadId));
        setAdminQueue(prev => prev.filter(u => u.id !== uploadId));
        setAdminNotification(\`Rejected and deleted upload (\${uploadId})\`);
      } catch (err) {
        console.error("Failed to reject upload:", err);
        setAdminNotification("Error rejecting upload. Check console.");
      }
    } else {`;

const rejectReplace = `  const handleRejectUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        const { auth } = await import('../firebase');
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/admin/reject-upload\`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
           body: JSON.stringify({ uploadId })
        });
        if (!res.ok) throw new Error("API failed");
        setAdminQueue(prev => prev.filter(u => u.id !== uploadId));
        setAdminNotification(\`Rejected and deleted upload (\${uploadId})\`);
      } catch (err) {
        console.error("Failed to reject upload:", err);
        setAdminNotification("Error rejecting upload. Check console.");
      }
    } else {`;
code = code.replace(rejectTarget, rejectReplace);

const deleteUserTarget = `  const handleDeleteUser = async (uid: string) => {
    if (!currentUser?.isAdmin) return;
    const confirmDelete = window.confirm(\`Are you sure you want to permanently delete user \${uid}?\`);
    if (!confirmDelete) return;

    if (isRealFirebase && db) {
      try {
        await deleteDoc(doc(db, 'users', uid));
        await deleteDoc(doc(db, 'admins', uid));
        setAdminNotification(\`Deleted user \${uid} records.\`);
        
        // Refresh directory if open
        if (showUserDirectory) {
           const usersSnap = await getDocs(collection(db, 'users'));
           setAllUsers(usersSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        }
      } catch (err) {
        console.error("Failed to delete user", err);
        setAdminNotification("Error deleting user. See console.");
      }
    }
  };`;

const deleteUserReplace = `  const handleDeleteUser = async (uid: string) => {
    if (!currentUser?.isAdmin) return;
    const confirmDelete = window.confirm(\`Are you sure you want to permanently delete user \${uid}?\`);
    if (!confirmDelete) return;

    if (isRealFirebase && db) {
      try {
        const { auth } = await import('../firebase');
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(\`\${getApiUrl().replace(/\\/$/, '')}/api/admin/delete-user\`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
           body: JSON.stringify({ uid })
        });
        if (!res.ok) throw new Error("API failed");
        setAdminNotification(\`Deleted user \${uid} records.\`);
        
        // Refresh directory if open
        if (showUserDirectory) {
           const usersSnap = await getDocs(collection(db, 'users'));
           setAllUsers(usersSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        }
      } catch (err) {
        console.error("Failed to delete user", err);
        setAdminNotification("Error deleting user. See console.");
      }
    }
  };`;
code = code.replace(deleteUserTarget, deleteUserReplace);

fs.writeFileSync('src/components/ProfileTab.tsx', code);
console.log("Patched ProfileTab.tsx for admin checks");
