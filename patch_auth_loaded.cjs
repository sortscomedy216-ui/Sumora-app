const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Add isAuthLoaded state
const stateBlock = `  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);`;
const newStateBlock = `  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [isAuthLoaded, setIsAuthLoaded] = useState(false);`;
code = code.replace(stateBlock, newStateBlock);

// Set isAuthLoaded in onAuthStateChanged
const authBlock = `      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        console.log("[Auth] Firebase Auth state changed:", firebaseUser ? \`User ID \${firebaseUser.uid}\` : "No user");
        window.dispatchEvent(new CustomEvent('runtime-trace', { detail: \`onAuthStateChanged: \${firebaseUser ? firebaseUser.uid : 'null'}\` }));`;
const newAuthBlock = `      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        setIsAuthLoaded(true);
        console.log("[Auth] Firebase Auth state changed:", firebaseUser ? \`User ID \${firebaseUser.uid}\` : "No user");
        window.dispatchEvent(new CustomEvent('runtime-trace', { detail: \`onAuthStateChanged: \${firebaseUser ? firebaseUser.uid : 'null'}\` }));`;
code = code.replace(authBlock, newAuthBlock);

// Also set it if not real firebase
const noFbBlock = `    if (!isRealFirebase) {
      localStorage.removeItem('sumora_user');
      setCurrentUser(null);
      return;
    }`;
const newNoFbBlock = `    if (!isRealFirebase) {
      localStorage.removeItem('sumora_user');
      setCurrentUser(null);
      setIsAuthLoaded(true);
      return;
    }`;
code = code.replace(noFbBlock, newNoFbBlock);

// Render logic
const renderBlock = `  if (showSplash) {
    return <Splash onComplete={handleSplashComplete} />;
  }

  if (isInitiallyLoading) {
    return <SkeletonFeed />;
  }

  if (!currentUser) {
    return <AuthScreen onLoginSuccess={() => setActiveTab('home')} />;
  }`;
const newRenderBlock = `  if (showSplash || !isAuthLoaded) {
    return <Splash onComplete={handleSplashComplete} />;
  }

  if (!currentUser) {
    return <AuthScreen onLoginSuccess={() => setActiveTab('home')} />;
  }

  if (isInitiallyLoading) {
    return <SkeletonFeed />;
  }`;
code = code.replace(renderBlock, newRenderBlock);

fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx");
