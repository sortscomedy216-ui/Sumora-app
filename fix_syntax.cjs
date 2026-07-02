const fs = require('fs');
let code = fs.readFileSync('src/components/ProfileTab.tsx', 'utf-8');

// I will just find the part that was messed up and replace it.
// The messed up part starts with:
// "setTimeout(() => setSuccessToast(null), 3500);\n\n    } catch (err) {"
// Let's replace it with the correct closing of handleSaveUsername, then the start of handleDeleteUpload.

const brokenPart = \`setTimeout(() => setSuccessToast(null), 3500);

    } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {\`;

const fixedPart = \`setTimeout(() => setSuccessToast(null), 3500);

    } catch (error) {
      console.error("Error saving username:", error);
      setUsernameMessage("An error occurred while saving your profile.");
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handleDeleteUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        await deleteDoc(doc(db, 'upload_queue', uploadId));
        setMyUploads((prev) => prev.filter(u => u.id !== uploadId));
        if (currentUser?.isAdmin) {
          setAdminQueue((prev) => prev.filter(u => u.id !== uploadId));
        }
      } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {\`;

if (code.includes(brokenPart)) {
  code = code.replace(brokenPart, fixedPart);
  fs.writeFileSync('src/components/ProfileTab.tsx', code);
  console.log("Fixed successfully.");
} else {
  console.log("Broken part not found. Here is the surrounding text:");
  const index = code.indexOf('setTimeout(() => setSuccessToast(null), 3500);');
  console.log(code.substring(index, index + 500));
}
