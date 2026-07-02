import re

with open("src/components/ProfileTab.tsx", "r") as f:
    content = f.read()

# I messed up by inserting a duplicate handleDeleteUpload that was truncated.
# The exact text I inserted:
inserted = """      setTimeout(() => setSuccessToast(null), 3500);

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
      try {"""

if inserted in content:
    # Now wait, the OLD part I matched and replaced was:
    """      setTimeout(() => setSuccessToast(null), 3500);

    } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {"""
    
    # I want to undo what fix.py did!
    content = content.replace(inserted, """      setTimeout(() => setSuccessToast(null), 3500);

    } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {""")
    
    with open("src/components/ProfileTab.tsx", "w") as f:
        f.write(content)
    print("Reverted fix.py")
else:
    print("Could not find inserted block")

