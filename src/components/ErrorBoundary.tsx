import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

export default function ErrorBoundary({ children }: ErrorBoundaryProps) {
  const [hasError, setHasError] = useState(false);
  const [errorDetails, setErrorDetails] = useState<string>('');

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      console.error('[Global Error Handler]:', event.error || event.message);
      setErrorDetails(event.message || 'Unknown runtime error');
      // If critical react rendering crash
      if (event.message && (event.message.includes('Minified React error') || event.message.includes('is not a function'))) {
        setHasError(true);
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.warn('[Unhandled Promise Rejection]:', event.reason);
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  const handleReload = () => {
    try {
      localStorage.removeItem('sumora_cached_feed');
    } catch {}
    window.location.reload();
  };

  if (hasError) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center font-sans select-none">
        <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-4">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black tracking-tight mb-2">Something went wrong</h1>
        <p className="text-zinc-400 text-sm max-w-sm mb-6 leading-relaxed">
          Sumora encountered an unexpected issue ({errorDetails || 'Runtime error'}). Tap below to reload fresh data safely.
        </p>
        <button
          onClick={handleReload}
          className="px-6 py-3 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm flex items-center gap-2 transition-all cursor-pointer shadow-lg active:scale-95"
        >
          <RefreshCw className="w-4 h-4" /> Reload App
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
