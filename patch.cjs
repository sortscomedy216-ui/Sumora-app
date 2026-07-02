const fs = require('fs');
let code = fs.readFileSync('src/components/ProfileTab.tsx', 'utf-8');

const startMarker = `          /* PROFILE DETAILS SCREEN */`;
const endMarker = `            {/* TAB SELECTOR: Saved vs Liked vs Uploads */}`;

const startIndex = code.indexOf(startMarker);
const endIndex = code.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.log("Markers not found");
  process.exit(1);
}

const replacement = `          /* PROFILE DETAILS SCREEN */
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col w-full max-w-lg mx-auto text-left relative"
          >
            {/* Header: Username and Menu */}
            <div className="flex items-center justify-between mb-6 px-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-1 font-sans">
                {dbUserProfile?.username || currentUser.displayName || 'user'} <span className="text-xs ml-1">▼</span>
              </h2>
              <div className="flex gap-4 items-center">
                <div className="w-6 h-6 border-2 border-white rounded-full flex items-center justify-center font-bold text-xs select-none">@</div>
                {/* Simulated Menu Icon */}
                <div className="flex flex-col gap-1 w-5 justify-center cursor-pointer">
                  <div className="h-0.5 bg-white w-full rounded"></div>
                  <div className="h-0.5 bg-white w-full rounded"></div>
                  <div className="h-0.5 bg-white w-full rounded"></div>
                </div>
              </div>
            </div>

            {/* Profile Image and Stats */}
            <div className="flex items-center gap-6 mb-4 px-4">
              <div 
                 className="relative group cursor-pointer shrink-0"
                 onClick={() => {
                    const letter = prompt('Enter a single letter for your profile picture:');
                    if (letter && letter.length === 1) {
                       if (isRealFirebase && db && currentUser) {
                           const userRef = doc(db, 'users', currentUser.uid);
                           setDoc(userRef, { photoLetter: letter.toUpperCase() }, { merge: true });
                       }
                    }
                 }}
                 title="Tap to change profile letter"
              >
                <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-pink-500 via-red-500 to-yellow-500 flex items-center justify-center text-4xl font-bold text-white shadow-lg overflow-hidden border-2 border-zinc-900">
                  {dbUserProfile?.photoLetter ? (
                    dbUserProfile.photoLetter
                  ) : (
                    currentUser.displayName?.charAt(0) || currentUser.email?.charAt(0).toUpperCase() || 'S'
                  )}
                </div>
                <div className="absolute bottom-0 right-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white border-2 border-black">
                   <Plus className="w-4 h-4" />
                </div>
              </div>

              <div className="flex gap-8 flex-1 justify-center text-center pr-4">
                 <div className="flex flex-col">
                    <span className="text-lg font-bold text-white">{myUploads.length}</span>
                    <span className="text-[11px] text-zinc-400">posts</span>
                 </div>
                 {/* Followers and Following removed as requested */}
              </div>
            </div>

            {/* Bio Section */}
            <div className="mb-4 text-sm px-4">
              <h3 className="font-bold text-white mb-1">{dbUserProfile?.name || currentUser.displayName || 'Sumora User'}</h3>
              <p className="text-zinc-200 leading-snug whitespace-pre-wrap max-w-xs break-words">
                 {dbUserProfile?.bio || ''}
              </p>
              {dbUserProfile?.link && (
                <a href="#" className="text-blue-400 flex items-center gap-1 mt-1 font-medium">
                  <span className="text-xs">🔗</span> {dbUserProfile.link}
                </a>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 mb-8 px-4">
              <button
                onClick={() => setIsEditingUsername(true)}
                className="flex-1 py-1.5 bg-zinc-800 text-white font-semibold rounded-lg text-sm hover:bg-zinc-700 transition-colors"
              >
                Edit profile
              </button>
              {currentUser?.isAdmin && (
                <button
                  onClick={() => setShowAdminPanel(true)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
                  title="Admin Panel"
                >
                   <ShieldCheck className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={handleLogoutAction}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-rose-500 flex items-center justify-center transition-colors"
                title="Logout"
              >
                 <LogOut className="w-5 h-5" />
              </button>
            </div>

            {/* Edit Profile Modal */}
            <AnimatePresence>
              {isEditingUsername && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
                >
                  <motion.div 
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.95 }}
                    className="w-full max-w-sm bg-zinc-900 rounded-2xl p-6 border border-zinc-800 shadow-2xl"
                  >
                     <h3 className="text-xl font-bold text-white mb-5 font-sans">Edit Profile</h3>
                     
                     <div className="space-y-4">
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Nickname (Display Name)</label>
                         <input 
                           type="text" 
                           value={tempUsername}
                           onChange={(e) => setTempUsername(e.target.value)}
                           className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500" 
                         />
                       </div>
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Username (must be available)</label>
                         <input 
                           type="text"
                           id="editUsernameInput"
                           defaultValue={dbUserProfile?.username || ''}
                           className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500" 
                         />
                       </div>
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Bio (Max 100 characters)</label>
                         <textarea 
                           maxLength={100}
                           rows={3}
                           id="editBioInput"
                           defaultValue={dbUserProfile?.bio || ''}
                           className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500 resize-none" 
                         />
                       </div>
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Email (Read Only)</label>
                         <input 
                           type="email" 
                           value={dbUserProfile?.email || currentUser.email || ''}
                           readOnly
                           className="w-full bg-zinc-900/50 border border-zinc-800 text-zinc-500 rounded-xl px-3.5 py-2.5 text-sm cursor-not-allowed" 
                         />
                       </div>
                     </div>

                     {usernameMessage && (
                        <p className="text-xs text-rose-400 font-medium mt-3 bg-rose-950/30 px-3 py-1.5 rounded-lg">
                          {usernameMessage}
                        </p>
                     )}

                     <div className="flex gap-3 mt-6">
                        <button 
                           onClick={() => setIsEditingUsername(false)}
                           className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold transition-colors"
                        >
                           Cancel
                        </button>
                        <button 
                           onClick={async () => {
                             const bioVal = (document.getElementById('editBioInput') as HTMLTextAreaElement)?.value || '';
                             const newUsername = (document.getElementById('editUsernameInput') as HTMLInputElement)?.value || '';
                             
                             if (isRealFirebase && db && currentUser) {
                               const userRef = doc(db, 'users', currentUser.uid);
                               
                               // Handle checking username availability if it changed
                               if (newUsername && newUsername !== dbUserProfile?.username) {
                                  try {
                                      const usernamesRef = collection(db, 'usernames');
                                      const q = query(usernamesRef, where('username', '==', newUsername));
                                      const querySnapshot = await getDocs(q);
                                      if (!querySnapshot.empty) {
                                          setUsernameMessage("Username is unavailable.");
                                          return;
                                      } else {
                                          // Delete old username mapping
                                          if (dbUserProfile?.username) {
                                              const oldUsernameRef = doc(db, 'usernames', dbUserProfile.username);
                                              await deleteDoc(oldUsernameRef);
                                          }
                                          // Set new username mapping
                                          const newUsernameRef = doc(db, 'usernames', newUsername);
                                          await setDoc(newUsernameRef, { uid: currentUser.uid });
                                          await setDoc(userRef, { username: newUsername }, { merge: true });
                                      }
                                  } catch (error) {
                                      console.error("Error updating username", error);
                                      setUsernameMessage("Failed to check username availability.");
                                      return;
                                  }
                               }

                               await setDoc(userRef, { bio: bioVal }, { merge: true });
                             }
                             handleSaveUsername(); // Saves the Name (tempUsername)
                           }}
                           disabled={isSavingUsername}
                           className="flex-1 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black font-bold transition-colors flex justify-center items-center gap-2"
                        >
                           {isSavingUsername ? (
                             <Sparkles className="w-4 h-4 animate-spin" />
                           ) : (
                             "Save"
                           )}
                        </button>
                     </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

`;

const newCode = code.slice(0, startIndex) + replacement + code.slice(endIndex);
fs.writeFileSync('src/components/ProfileTab.tsx', newCode);
console.log("Patched successfully");
