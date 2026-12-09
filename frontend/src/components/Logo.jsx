import React from 'react';

export const Logo = ({ size = 'medium', showTagline = false, variant = 'default' }) => {
  const sizeMap = {
    small: { icon: 28, text: '1.2rem', sub: '0.65rem' },
    medium: { icon: 38, text: '1.5rem', sub: '0.75rem' },
    large: { icon: 54, text: '2.2rem', sub: '0.85rem' },
  };

  const currentSize = sizeMap[size] || sizeMap.medium;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', userSelect: 'none' }}>
      <img
        src="/logo.jpg"
        alt="Klaso Logo"
        width={currentSize.icon}
        height={currentSize.icon}
        style={{
          borderRadius: '12px',
          objectFit: 'cover',
          border: '1.5px solid rgba(99, 102, 241, 0.15)',
          boxShadow: '0 2px 8px rgba(99, 102, 241, 0.15)'
        }}
      />

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span
          className="brand-font"
          style={{
            fontSize: currentSize.text,
            fontWeight: 800,
            letterSpacing: '0.02em',
            color: variant === 'light' ? '#FFFFFF' : '#1e293b',
            lineHeight: 1
          }}
        >
          KLASO
        </span>
        {showTagline && (
          <span
            style={{
              fontSize: currentSize.sub,
              fontWeight: 600,
              color: variant === 'light' ? '#E0E7FF' : '#64748B',
              letterSpacing: '0.02em',
              marginTop: '2px',
            }}
          >
            Smart Student Companion
          </span>
        )}
      </div>
    </div>
  );
};
