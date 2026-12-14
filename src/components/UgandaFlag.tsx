import React from 'react';

interface UgandaFlagProps {
  className?: string;
}

export const UgandaFlag: React.FC<UgandaFlagProps> = ({ className = 'w-6 h-4' }) => (
  <svg
    viewBox="0 0 36 24"
    aria-label="Uganda flag"
    role="img"
    className={`${className} rounded-[3px] border border-black/15 shrink-0`}
  >
    <rect width="36" height="4" y="0" fill="#111111" />
    <rect width="36" height="4" y="4" fill="#FCDC04" />
    <rect width="36" height="4" y="8" fill="#D90000" />
    <rect width="36" height="4" y="12" fill="#111111" />
    <rect width="36" height="4" y="16" fill="#FCDC04" />
    <rect width="36" height="4" y="20" fill="#D90000" />
    <circle cx="18" cy="12" r="4.6" fill="#FFFFFF" />
    {/* Stylized Grey Crowned Crane emblem */}
    <path
      d="M17.8 8.7c.7 0 1.2.4 1.3.9.4 0 .8.2.9.6-.4.1-.7.1-.9 0-.1.4-.4.7-.4 1.2.6.3 1.1.9 1.1 1.7 0 .8-.5 1.4-1.3 1.6v1.2h-.6v-1.2h-.5v1.2h-.6v-1.4c-.5-.3-.8-.8-.8-1.4 0-.7.5-1.3 1.1-1.6v-.9c-.3-.2-.5-.5-.5-.9 0-.6.5-1 1.2-1Z"
      fill="#111111"
    />
    <path d="M17.2 8.4l.6-.6.5.6-.5.3z" fill="#D90000" />
  </svg>
);
