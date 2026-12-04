import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { CURATED_AVATAR_PRESETS } from '../../domain/authTypes';

interface UserAvatarProps {
  displayName: string;
  avatarPreset?: string;
  avatarDataUrl?: string | null;
  verified?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showVerifiedDot?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  displayName,
  avatarPreset,
  avatarDataUrl,
  verified = false,
  size = 'md',
  showVerifiedDot = false,
  className = '',
}) => {
  const preset =
    CURATED_AVATAR_PRESETS.find((p) => p.id === avatarPreset) ?? CURATED_AVATAR_PRESETS[0];

  return (
    <div className={`relative inline-flex w-fit shrink-0 ${className}`}>
      {avatarDataUrl ? (
        <img
          src={avatarDataUrl}
          alt={displayName}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-white/15 shadow-sm`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${SIZE_CLASSES[size]} rounded-full font-display font-bold text-white flex items-center justify-center border border-white/15 shadow-sm select-none`}
          style={{
            background: `linear-gradient(135deg, ${preset.bgFrom} 0%, ${preset.bgTo} 100%)`,
          }}
        >
          {getInitials(displayName)}
        </div>
      )}

      {showVerifiedDot && verified && (
        <span
          title="Verified email"
          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#15171C] flex items-center justify-center"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[#71B8A4]" aria-hidden="true" />
        </span>
      )}
    </div>
  );
};
