const fs = require('fs');
let code = fs.readFileSync('src/components/SearchTabContent.tsx', 'utf-8');

const stateBlock = `  const [searching, setSearching] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState('');`;

const newStateBlock = `  const [searching, setSearching] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [bannedSearch, setBannedSearch] = useState(false);`;

if (code.includes(stateBlock)) {
  code = code.replace(stateBlock, newStateBlock);
}

const target = `      const { isSafeWord } = await import('../lib/moderation');
      if (!isSafeWord(term)) {
        setSearchResults([]);
        setSearching(false);
        return;
      }`;

const replacement = `      const { isSafeWord } = await import('../lib/moderation');
      if (!isSafeWord(term)) {
        setSearchResults([]);
        setSearching(false);
        setBannedSearch(true);
        return;
      } else {
        setBannedSearch(false);
      }`;

if (code.includes(target)) {
  code = code.replace(target, replacement);
}

// Add the message to the UI
const noResultsTarget = `            {debouncedQuery && !searching && searchResults.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center px-4">`;

const noResultsReplacement = `            {bannedSearch && (
              <div className="flex flex-col items-center justify-center py-20 text-center px-4">
                <p className="text-zinc-500 font-sans mt-4">Search unavailable</p>
              </div>
            )}
            {!bannedSearch && debouncedQuery && !searching && searchResults.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center px-4">`;

if (code.includes(noResultsTarget)) {
  code = code.replace(noResultsTarget, noResultsReplacement);
}

fs.writeFileSync('src/components/SearchTabContent.tsx', code);
console.log("Patched SearchTabContent");
