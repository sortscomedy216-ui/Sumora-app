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
          <SumoraLogo className="w-32 h-32 md:w-36 md:h-36 drop-shadow-2xl shadow-zinc-500/10" />
        </div>

        <h1
          className="text-4xl md:text-5xl font-black tracking-tight text-white mt-6 font-sans select-none"
        >
          Sumora
        </h1>
      </div>

      </div>
  );
}
