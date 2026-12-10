import { useEffect, useState } from 'react';
import type {
  AvatarDecorationId,
  NameEffectId,
  PresenceStatus,
  RankDefinition,
  StoreProductRecord,
} from '../types';
import { AvatarFrameOverlay, getNameTypographyProps } from './DecorationRenderer';

interface AvatarProps {
  src?: string | null;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: PresenceStatus;
  showStatus?: boolean;
  decoration?: AvatarDecorationId;
  frameId?: string | null;
  animatedDecorationId?: string | null;
  catalogMap?: Map<string, StoreProductRecord>;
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

export function Avatar({
  src,
  username,
  size = 'md',
  status = 'offline',
  showStatus = false,
  decoration = 'none',
  frameId,
  animatedDecorationId,
  catalogMap,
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
      <AvatarFrameOverlay
        decoration={decoration}
        frameId={frameId}
        animatedDecorationId={animatedDecorationId}
        catalogMap={catalogMap}
      />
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
  nameColorId,
  usernameEffectId,
  catalogMap,
  className = '',
}: {
  username: string;
  effect?: NameEffectId;
  nameColorId?: string | null;
  usernameEffectId?: string | null;
  catalogMap?: Map<string, StoreProductRecord>;
  className?: string;
}) {
  const typo = getNameTypographyProps(effect, nameColorId, usernameEffectId, catalogMap);
  return (
    <span className={`${typo.className} ${className}`} style={typo.style}>
      {username}
    </span>
  );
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
