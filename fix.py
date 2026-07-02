with open("src/components/ProfileTab.tsx", "r") as f:
    content = f.read()

broken_part = """      setTimeout(() => setSuccessToast(null), 3500);

    } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {"""

fixed_part = """      setTimeout(() => setSuccessToast(null), 3500);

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

if broken_part in content:
    content = content.replace(broken_part, fixed_part)
    with open("src/components/ProfileTab.tsx", "w") as f:
        f.write(content)
    print("Fixed!")
else:
    print("Broken part not found. Finding index of setTimeout")
    idx = content.find("setTimeout(() => setSuccessToast(null), 3500);")
    print(content[idx:idx+300])

