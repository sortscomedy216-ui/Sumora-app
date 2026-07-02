const fs = require('fs');
let code = fs.readFileSync('src/components/ProfileTab.tsx', 'utf-8');

const startMarker = `            {/* TAB SELECTOR: Saved vs Liked vs Uploads */}`;
const endMarker = `            {/* MASONRY FEED OF SELECTED SUBTAB */}`;

const startIndex = code.indexOf(startMarker);
const endIndex = code.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.log("Markers not found");
  process.exit(1);
}

const replacement = `            {/* TAB SELECTOR: Uploads, Saved, Liked */}
            <div className="flex items-center justify-around border-b border-zinc-850 w-full mb-1">
              <button
                onClick={() => setActiveSubTab('uploads')}
                className={\`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer \${
                  activeSubTab === 'uploads' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }\`}
                title="Posts"
              >
                <svg aria-label="Posts" className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.982c-4.975 0-9.018 4.043-9.018 9.018 0 4.975 4.043 9.018 9.018 9.018 4.975 0 9.018-4.043 9.018-9.018 0-4.975-4.043-9.018-9.018-9.018zm0 16.536c-4.146 0-7.518-3.372-7.518-7.518 0-4.146 3.372-7.518 7.518-7.518 4.146 0 7.518 3.372 7.518 7.518 0 4.146-3.372 7.518-7.518 7.518zM8.5 7.5h7c.553 0 1 .447 1 1v7c0 .553-.447 1-1 1h-7c-.553 0-1-.447-1-1v-7c0-.553.447-1 1-1zm6 7.5v-6h-5v6h5z"></path></svg>
                {activeSubTab === 'uploads' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('saved')}
                className={\`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer \${
                  activeSubTab === 'saved' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }\`}
                title="Saved"
              >
                <svg aria-label="Saved" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="5 3 19 3 19 21 12 16 5 21 5 3"></polygon></svg>
                {activeSubTab === 'saved' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('liked')}
                className={\`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer \${
                  activeSubTab === 'liked' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }\`}
                title="Liked"
              >
                <svg aria-label="Liked" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                {activeSubTab === 'liked' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>
            </div>

`;

const newCode = code.slice(0, startIndex) + replacement + code.slice(endIndex);
fs.writeFileSync('src/components/ProfileTab.tsx', newCode);
console.log("Patched successfully");
