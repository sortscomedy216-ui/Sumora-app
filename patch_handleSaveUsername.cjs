const fs = require('fs');
let code = fs.readFileSync('src/components/ProfileTab.tsx', 'utf-8');

const startMarker = `  const handleSaveUsername = async () => {`;
const endMarker = `    } catch (err) {`;

const startIndex = code.indexOf(startMarker);
const endIndex = code.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.log("Markers not found");
  process.exit(1);
}

const replacement = `  const handleSaveUsername = async () => {
    if (!tempUsername.trim()) {
      setUsernameMessage("Name cannot be empty!");
      return;
    }
    setIsSavingUsername(true);
    setUsernameMessage(null);
    try {
      const cleanedName = tempUsername.trim();

      // 1. Sync User data to Firestore users/{uid}
      if (isRealFirebase && db && currentUser) {
        const userRef = doc(db, 'users', currentUser.uid);
        await setDoc(userRef, {
          name: cleanedName,
          hasSetCustomUsername: true
        }, { merge: true });
        console.log("Successfully updated custom user profile inside users/{uid} in Firestore.");
      }

      // 2. Update active Firebase Auth database if currentUser exists (e.g. on web)
      if (isRealFirebase && auth && auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: cleanedName
        });
      }

      // 3. Sync local state
      const updatedUser = {
        ...currentUser,
        displayName: cleanedName
      };
      onUpdateUser(updatedUser);
      setIsEditingUsername(false);
      setUsernameMessage(null);
      setSuccessToast("Profile successfully updated");
      setTimeout(() => setSuccessToast(null), 3500);

`;

const newCode = code.slice(0, startIndex) + replacement + code.slice(endIndex);
fs.writeFileSync('src/components/ProfileTab.tsx', newCode);
console.log("Patched successfully");
