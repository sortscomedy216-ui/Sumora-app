import { useEffect } from 'react';
import { motion } from 'motion/react';
import SumoraLogo from './SumoraLogo';

interface SplashProps {
  onComplete: () => void;
}

export default function Splash({ onComplete }: SplashProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 2800); // 2.8 seconds duration for dynamic feel
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div id="sumora-splash-screen" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-white overflow-hidden select-none selection:bg-white selection:text-black">
      {/* Background glowing gradients - keeping it subtle for ambient modern app vibe */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-zinc-600/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-zinc-800/5 rounded-full blur-3xl pointer-events-none" />
 
      {/* Main Brand Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="text-center flex flex-col items-center z-10"
      >
        <motion.div
          initial={{ rotate: -8, scale: 0.8 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: "spring", damping: 14, delay: 0.2 }}
        >
          <SumoraLogo className="w-32 h-32 md:w-36 md:h-36 drop-shadow-2xl shadow-zinc-500/10" />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.7, ease: "easeOut" }}
          className="text-5xl font-black tracking-tight text-white mt-6 font-sans select-none"
        >
          Sumora
        </motion.h1>
      </motion.div>
    </div>
  );
}

