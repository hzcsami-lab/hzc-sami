import { useEffect, useState } from 'react';
import { NAME_EFFECTS } from '../lib/api';
import type { AvatarDecorationId, NameEffectId, PresenceStatus, RankDefinition } from '../types';

interface AvatarProps {
  src?: string | null;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: PresenceStatus;
  showStatus?: boolean;
  decoration?: AvatarDecorationId;
  hasStory?: boolean;
  hasUnviewedStory?: boolean;
  onStoryClick?: () => void;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-11 h-11 text-base',
  xl: 'w-16 h-16 text-xl',
};

const DOT_SIZE_MAP = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-2',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-[3px]',
};

export const STATUS_LABELS: Record<PresenceStatus, string> = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
};

export const STATUS_COLORS: Record<PresenceStatus, string> = {
  online: 'bg-emerald-500',
  idle: 'bg-amber-500',
  dnd: 'bg-rose-500',
  offline: 'bg-zinc-500',
};

function AvatarDecorationOverlay({
  decoration,
  size,
}: {
  decoration: AvatarDecorationId;
  size: keyof typeof SIZE_MAP;
}) {
  if (decoration === 'none') return null;
  const strokeWidth = size === 'xs' || size === 'sm' ? 2.4 : 2.1;

  if (decoration === 'nexora_halo') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[10%] w-[120%] h-[120%] z-10"
      >
        <defs>
          <linearGradient id="nexoraHaloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8E82FF" />
            <stop offset="55%" stopColor="#6D5DF6" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="url(#nexoraHaloGrad)"
          strokeWidth={strokeWidth * 1.4}
          strokeDasharray="195 36"
          strokeLinecap="round"
        />
        <circle cx="84" cy="22" r="4.2" fill="#93C5FD" />
      </svg>
    );
  }

  if (decoration === 'orbital_ring') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] z-10"
      >
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="#38BDF8"
          strokeWidth={strokeWidth * 1.1}
          strokeOpacity="0.85"
          strokeDasharray="14 8"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="47"
          ry="20"
          transform="rotate(-24 50 50)"
          fill="none"
          stroke="#818CF8"
          strokeWidth={strokeWidth}
          strokeOpacity="0.9"
        />
        <circle cx="15" cy="64" r="3.5" fill="#38BDF8" />
      </svg>
    );
  }

  if (decoration === 'prism_frame') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[11%] w-[122%] h-[122%] z-10"
      >
        <polygon
          points="50,3 97,50 50,97 3,50"
          fill="none"
          stroke="#C084FC"
          strokeWidth={strokeWidth * 1.15}
          strokeOpacity="0.85"
        />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="#6D5DF6"
          strokeWidth={strokeWidth * 1.1}
        />
      </svg>
    );
  }

  if (decoration === 'cyan_pulse_frame') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] z-10 nexora-spin-slow"
      >
        <defs>
          <linearGradient id="cyanPulseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="50%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#6D5DF6" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="url(#cyanPulseGrad)"
          strokeWidth={strokeWidth * 1.45}
          strokeDasharray="90 22 40 22"
          strokeLinecap="round"
        />
        <circle cx="86" cy="50" r="4" fill="#22D3EE" />
      </svg>
    );
  }

  if (decoration === 'aurora_crown_frame') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] z-10 nexora-spin-slow"
      >
        <defs>
          <linearGradient id="auroraCrownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#6D5DF6" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="url(#auroraCrownGrad)"
          strokeWidth={strokeWidth * 1.4}
          strokeDasharray="150 28"
          strokeLinecap="round"
        />
        <polygon points="50,1 55,11 45,11" fill="#22D3EE" />
        <polygon points="50,99 55,89 45,89" fill="#C084FC" />
      </svg>
    );
  }

  // cobalt_crest
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[10%] w-[120%] h-[120%] z-10"
    >
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="#3B82F6"
        strokeWidth={strokeWidth * 1.4}
        strokeDasharray="62 18"
        strokeLinecap="round"
      />
      <polygon points="50,2 56,11 44,11" fill="#60A5FA" />
      <polygon points="50,98 56,89 44,89" fill="#818CF8" />
    </svg>
  );
}

export function Avatar({
  src,
  username,
  size = 'md',
  status = 'offline',
  showStatus = false,
  decoration = 'none',
  hasStory = false,
  hasUnviewedStory = false,
  onStoryClick,
  className = '',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials =
    username
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || username.slice(0, 2).toUpperCase();

  const innerAvatar = (
    <div
      className={`${SIZE_MAP[size]} rounded-full overflow-hidden bg-gradient-to-br from-[#6D5DF6] via-[#3B82F6] to-[#06B6D4] flex items-center justify-center font-display font-bold text-white ring-1 ring-white/10`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={username}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );

  return (
    <div className={`relative inline-flex shrink-0 select-none ${className}`}>
      <AvatarDecorationOverlay decoration={decoration} size={size} />
      {hasStory ? (
        <button
          type="button"
          onClick={(e) => {
            if (onStoryClick) {
              e.stopPropagation();
              onStoryClick();
            }
          }}
          title="View 24h Story"
          className={`rounded-full p-[2px] cursor-pointer ${
            hasUnviewedStory
              ? 'bg-gradient-to-tr from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE]'
              : 'bg-zinc-600'
          }`}
        >
          <div className="rounded-full p-[1.5px] bg-[#16171B]">{innerAvatar}</div>
        </button>
      ) : (
        innerAvatar
      )}
      {showStatus && (
        <span
          title={STATUS_LABELS[status]}
          aria-label={STATUS_LABELS[status]}
          className={`absolute -bottom-0.5 -right-0.5 z-20 rounded-full border-[#16171B] ${DOT_SIZE_MAP[size]} ${STATUS_COLORS[status]}`}
        />
      )}
    </div>
  );
}

export function NameText({
  username,
  effect = 'none',
  className = '',
}: {
  username: string;
  effect?: NameEffectId;
  className?: string;
}) {
  const effectClass = NAME_EFFECTS[effect]?.className || 'text-white';
  return <span className={`${effectClass} ${className}`}>{username}</span>;
}

export function RankBadges({
  rankIds = [],
  ranks = [],
  maxCount = 3,
}: {
  rankIds?: string[];
  ranks?: RankDefinition[];
  maxCount?: number;
}) {
  if (!rankIds.length || !ranks.length) return null;
  const resolved = rankIds
    .map((id) => ranks.find((r) => r.id === id && r.active))
    .filter((r): r is RankDefinition => Boolean(r))
    .slice(0, maxCount);

  if (resolved.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      {resolved.map((r) => (
        <span
          key={r.id}
          title={r.description || r.name}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide whitespace-nowrap border border-white/10"
          style={{ background: r.bgGradient || '#262830', color: r.color || '#fff' }}
        >
          <span aria-hidden="true">{r.icon}</span>
          <span>{r.name}</span>
        </span>
      ))}
    </span>
  );
}
