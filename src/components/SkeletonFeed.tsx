import React, { useState, useEffect } from 'react';
import { Plus, MessageSquare } from 'lucide-react';
import SumoraLogo from './SumoraLogo';

export default function SkeletonFeed() {
  const [cols, setCols] = useState(2);

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      if (w >= 768) {
        setCols(4);
      } else if (w >= 640) {
        setCols(3);
      } else {
        setCols(2);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fixed structured heights that look gorgeous in staggered masonry column structure
  const skeletonHeights: Record<number, number[]> = {
    // Column 0
    0: [260, 420, 290, 320],
    // Column 1
    1: [380, 270, 390, 240],
    // Column 2 (only active >= sm)
    2: [310, 350, 250, 410],
    // Column 3 (only active >= md)
    3: [240, 380, 440, 280],
  };

  return (
    <div className="min-h-screen bg-black text-white font-sans flex flex-col justify-between overflow-x-hidden selection:bg-red-600/30 selection:text-red-500">
      
      {/* Premium Header mimicking Pinterest with our logo and search */}
      <header className="sticky top-0 z-50 bg-black border-b border-zinc-900/40 py-4 px-4 sm:px-6 shrink-0 select-none">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          
          {/* Logo with Sumora Brand Typography */}
          <div className="flex items-center gap-2.5 cursor-pointer">
            <SumoraLogo className="w-9 h-9 border border-zinc-800/40" />
            <span className="text-2xl font-black font-sans tracking-tight text-white select-none">
              Sumora
            </span>
          </div>

          {/* Dummy centered search representation box inside skeleton to feel extremely authentic */}
          <div className="hidden md:flex flex-1 max-w-lg items-center bg-zinc-900/50 border border-zinc-850/40 rounded-full px-4.5 py-2">
            <div className="w-4 h-4 rounded-full border border-zinc-700 mr-2.5" />
            <div className="h-3 w-40 bg-zinc-800/70 rounded-full animate-pulse" />
          </div>

          {/* Action buttons matching screenshot */}
          <div className="flex items-center gap-3">
            {/* Create option */}
            <button className="w-9.5 h-9.5 rounded-full bg-zinc-900/60 border border-zinc-850/40 flex items-center justify-center text-zinc-400">
              <Plus className="w-5 h-5 stroke-[2.5px]" />
            </button>

            {/* Conversation / chat option */}
            <button className="w-9.5 h-9.5 rounded-full bg-zinc-900/60 border border-zinc-850/40 flex items-center justify-center text-zinc-400 relative">
              <MessageSquare className="w-4.5 h-4.5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-650 animate-ping"></span>
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600"></span>
            </button>
          </div>

        </div>
      </header>

      {/* Main Skeleton Masonry Cards Feed Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24">
        <div 
          className="grid gap-4 items-start w-full"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: cols }).map((_, colIdx) => (
            <div key={colIdx} className="flex flex-col gap-4">
              {skeletonHeights[colIdx].map((height, cardIdx) => (
                <div 
                  key={cardIdx}
                  className="metallic-skeleton w-full rounded-[24px] relative overflow-hidden flex flex-col justify-end p-4 group transition-transform duration-300 hover:scale-[1.01]"
                  style={{ 
                    height: `${height}px`,
                  }}
                >
                  {/* Subtle inner card glass reflection gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

                  {/* Tiny simulated textual outline block at the bottom to represent pending titles */}
                  <div className="w-3/4 h-3 bg-white/5 rounded-full mb-2 animate-pulse" />
                  <div className="w-1/2 h-2 bg-white/5 rounded-full animate-pulse" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </main>

      {/* Aesthetic bottom bar suggestion just to keep it beautifully pinned */}
      <footer className="fixed bottom-0 left-0 right-0 py-4 px-6 bg-black/90 backdrop-blur-md border-t border-zinc-900/60 text-center text-[10px] uppercase tracking-widest text-zinc-500 font-mono select-none">
        <div className="flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
          <span>Synchronizing Creative Inspiration Workspace Assets...</span>
        </div>
      </footer>

    </div>
  );
}
