import React, { useEffect } from 'react';

interface MobileAuthGateProps {
  sessionId?: string;
}

export default function MobileAuthGate({ sessionId }: MobileAuthGateProps) {
  useEffect(() => {
    // Determine the backend API URL (this handles token generation)
    const backendUrl = import.meta.env.VITE_API_URL || 'https://sumora-app.onrender.com';
    // Immediately redirect to the server's OAuth login flow
    window.location.href = `${backendUrl}/api/auth/google/login`;
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: 'black', color: 'white', fontFamily: 'sans-serif' }}>
      <p style={{ opacity: 0.5, fontSize: '0.875rem' }}>Redirecting to secure login...</p>
    </div>
  );
}
