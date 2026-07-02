const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

const targetStr = "// Set up dynamic real-time admin sync";
const startIdx = code.indexOf(targetStr);
if (startIdx !== -1) {
  const endStr = "});";
  let endIdx = code.indexOf(endStr, startIdx);
  // Need to find the end of the onSnapshot block which handles the error callback
  const errorCallbackStr = "console.warn(\"Real-time admin subscription failed:\", snapErr.message);\n              });";
  endIdx = code.indexOf(errorCallbackStr, startIdx);
  if (endIdx !== -1) {
     endIdx += errorCallbackStr.length;
     const before = code.substring(0, startIdx);
     const after = code.substring(endIdx);
     
     const adminSnapReplace = `// Verify Admin Access via secure backend API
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
                           const updated = { ...prev, isAdmin: data.isAdmin, isSuperAdmin: data.isSuperAdmin };
                           localStorage.setItem('sumora_user', JSON.stringify(updated));
                           return updated;
                         }
                         return prev;
                       });
                    }
                 } catch (err) {
                    console.error("Admin verification failed:", err);
                 }
              });`;
              
     code = before + adminSnapReplace + after;
  }
}

fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx admin sync block");
