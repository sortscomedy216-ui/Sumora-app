import { useEffect } from 'react';
import SumoraLogo from './SumoraLogo';

interface SplashProps {
  onComplete: () => void;
}

export default function Splash({ onComplete }: SplashProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 1500); // reduced slightly since there are no animations
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div id="sumora-splash-screen" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-white overflow-hidden select-none selection:bg-white selection:text-black">
      {/* Background glowing gradients - keeping it subtle for ambient modern app vibe */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-zinc-600/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-zinc-800/5 rounded-full blur-3xl pointer-events-none" />
 
      {/* Main Brand Container */}
      <div
        className="text-center flex flex-col items-center z-10"
      >
        <div>
          <SumoraLogo className="w-32 h-32 md:w-40 md:h-40 drop-shadow-2xl shadow-zinc-500/10" />
        </div>

        <h1
          className="text-4xl md:text-5xl font-black tracking-tight text-white mt-6 font-sans select-none"
        >
          Sumora
        </h1>
      </div>

      {/* VedoWorld bottom branding (like Meta branding at bottom of Facebook/Instagram splash screens) */}
      <div
        className="absolute bottom-10 flex flex-col items-center gap-1.5 z-10"
      >
        {/* Actual Google Drive Image Logo with multi-tier high-performance fallbacks */}
        <div className="w-8 h-8 flex items-center justify-center rounded-lg overflow-hidden select-none">
          <img 
            src="https://lh3.googleusercontent.com/d/1tY9uVMKkL5Cn3tOUU94MI67PYFVUwUHq" 
            alt="VedoWorld Logo" 
            className="w-full h-full object-contain filter drop-shadow-[0_1px_5px_rgba(255,255,255,0.2)]"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              const fallbackUrl = "https://drive.google.com/thumbnail?sz=w120&id=1tY9uVMKkL5Cn3tOUU94MI67PYFVUwUHq";
              if (target.src !== fallbackUrl) {
                target.src = fallbackUrl;
              }
            }}
          />
        </div>

        {/* VedoWorld clean branding text styled exactly like Meta branding */}
        <span className="text-[8px] font-bold tracking-[0.28em] uppercase text-zinc-500 font-sans select-none">
          vedoworld
        </span>
      </div>
    </div>
  );
}

