import React, { useState } from 'react';

/**
 * Modern pastel StudentAvatar component.
 * - Safely handles uploaded profile pictures with onError fallback.
 * - Detects repeated/generic stock photo URLs or missing images.
 * - Generates high-quality, distinctive pastel initials avatars based on the student's actual name and ID.
 */
const PASTEL_THEMES = [
  { bg: '#f5f3ff', border: '#ddd6fe', text: '#6d28d9' }, // Lavender
  { bg: '#f0f9ff', border: '#bae6fd', text: '#0369a1' }, // Powder Blue
  { bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d' }, // Sage Mint
  { bg: '#fff7ed', border: '#fed7aa', text: '#c2410c' }, // Apricot Peach
  { bg: '#fff1f2', border: '#fecdd3', text: '#be123c' }, // Blush Rose
  { bg: '#fdf4ff', border: '#f5d0fe', text: '#a21caf' }, // Pastel Orchid
  { bg: '#ecfeff', border: '#a5f3fc', text: '#0e7490' }  // Ocean Mint
];

export const StudentAvatar = ({
  name = '',
  profilePic = null,
  studentId = 0,
  size = 42,
  className = ''
}) => {
  const [imgError, setImgError] = useState(false);

  // Compute initials
  const cleanName = (name || '').trim();
  const parts = cleanName.split(/\s+/).filter(Boolean);
  let initials = 'ST';
  if (parts.length >= 2) {
    initials = (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  } else if (parts.length === 1 && parts[0].length >= 2) {
    initials = parts[0].substring(0, 2).toUpperCase();
  } else if (parts.length === 1) {
    initials = parts[0][0].toUpperCase();
  }

  // Deterministic palette pick
  const seed = (typeof studentId === 'number' ? studentId : 0) + cleanName.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const theme = PASTEL_THEMES[Math.abs(seed) % PASTEL_THEMES.length];

  // Check if profilePic is the known repeated seed photo or invalid
  const isRepeatedSeedImage = typeof profilePic === 'string' && profilePic.includes('photo-1534528741775-53994a69daeb');
  const hasValidPersonalPhoto = profilePic && !imgError && !isRepeatedSeedImage;

  if (hasValidPersonalPhoto) {
    return (
      <img
        src={profilePic}
        alt={cleanName}
        onError={() => setImgError(true)}
        className={className}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '50%',
          objectFit: 'cover',
          border: `1.5px solid ${theme.border}`,
          flexShrink: 0
        }}
      />
    );
  }

  // Render initials avatar
  return (
    <div
      className={className}
      title={cleanName}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        borderRadius: '50%',
        backgroundColor: theme.bg,
        border: `1.5px solid ${theme.border}`,
        color: theme.text,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: size >= 40 ? '0.88rem' : '0.78rem',
        letterSpacing: '0.5px',
        userSelect: 'none',
        flexShrink: 0,
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)'
      }}
    >
      {initials}
    </div>
  );
};

