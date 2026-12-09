import React, { useEffect, useState } from 'react';
import { Logo } from './Logo';

export const SplashScreen = ({ onFinish }) => {
  const [fade, setFade] = useState(false);

  useEffect(() => {
    const timer1 = setTimeout(() => setFade(true), 1500);
    const timer2 = setTimeout(() => onFinish(), 1850);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [onFinish]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'radial-gradient(circle at 50% 40%, #f5f3ff 0%, #faf9f6 60%, #e0f2fe 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fade ? 0 : 1,
        transition: 'opacity 0.35s ease-out',
        color: 'var(--text-main)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px',
          transform: 'scale(1.1)',
        }}
      >
        <Logo size="large" showTagline={true} />

        <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
          <div className="dot-pulse" style={{ backgroundColor: 'var(--primary)', animationDelay: '0s' }}></div>
          <div className="dot-pulse" style={{ backgroundColor: 'var(--pastel-blue-accent)', animationDelay: '0.2s' }}></div>
          <div className="dot-pulse" style={{ backgroundColor: 'var(--pastel-mint-accent)', animationDelay: '0.4s' }}></div>
        </div>
      </div>

      <style>{`
        .dot-pulse {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          animation: dotBounce 1.2s infinite ease-in-out;
        }
        @keyframes dotBounce {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
          40% { transform: scale(1.2); opacity: 1; }
        }
      `}</style>
    </div>
  );
};
