const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const target = `      const docRef = adminDb.collection("usernames").doc(username);
      const docSnap = await docRef.get();
      console.log(\`[Auth API] Username \${username} doc exists: \${docSnap.exists}\`);
      return res.json({ available: !docSnap.exists });`;

const replacement = `      // Check both 'usernames' collection and query 'users' collection to be absolutely sure
      const docRef = adminDb.collection("usernames").doc(username);
      const docSnap = await docRef.get();
      const usersQuery = await adminDb.collection("users").where("username", "==", username).limit(1).get();
      const isTaken = docSnap.exists || !usersQuery.empty;
      console.log(\`[Auth API] Username \${username} taken: \${isTaken}\`);
      return res.json({ available: !isTaken });`;

if (code.includes(target)) {
  code = code.replace(target, replacement);
  fs.writeFileSync('server.ts', code);
  console.log("Patched server.ts /check-username");
} else {
  console.log("Target block not found");
}
