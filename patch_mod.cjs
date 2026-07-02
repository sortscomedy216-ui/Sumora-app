const fs = require('fs');
let code = fs.readFileSync('src/lib/moderation.ts', 'utf-8');

const target = `export const bannedWords = [`;
const replacement = `export const bannedWords = [
  "pron",`;
code = code.replace(target, replacement);

fs.writeFileSync('src/lib/moderation.ts', code);
console.log("Patched moderation");
