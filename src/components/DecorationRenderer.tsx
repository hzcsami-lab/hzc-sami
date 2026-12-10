import React, { useId } from 'react';
import { findBuiltInDecoration } from '../shared/decorationCatalog';
import { resolveApiUrl } from '../lib/api';
import type {
  AvatarDecorationId,
  DecorationRenderConfig,
  NameEffectId,
  StoreProductRecord,
} from '../types';

export function resolveDecorationItem(
  id: string | null | undefined,
  catalogMap?: Map<string, StoreProductRecord>
): StoreProductRecord | undefined {
  if (!id || id === 'none' || id === 'default' || id === 'obsidian') return undefined;
  return catalogMap?.get(id) || findBuiltInDecoration(id);
}

const LEGACY_FRAME_CONFIGS: Record<string, DecorationRenderConfig> = {
  nexora_halo: { motif: 'zenith-ring', primary: '#6D5DF6', secondary: '#22D3EE', accent: '#A78BFA', animation: 'none' },
  orbital_ring: { motif: 'orbit-dots', primary: '#3B82F6', secondary: '#22D3EE', accent: '#818CF8', animation: 'spin' },
  prism_frame: { motif: 'prism-spin', primary: '#7C3AED', secondary: '#06B6D4', accent: '#EC4899', animation: 'spin' },
  cobalt_crest: { motif: 'crest-bracket', primary: '#3B82F6', secondary: '#60A5FA', accent: '#22D3EE', animation: 'none' },
  cyan_pulse_frame: { motif: 'pulse-rings', primary: '#06B6D4', secondary: '#3B82F6', accent: '#67E8F9', animation: 'pulse' },
  aurora_crown_frame: { motif: 'aurora-spin', primary: '#22D3EE', secondary: '#8B5CF6', accent: '#EC4899', animation: 'spin' },
};

function getFrameConfig(
  id: string | null | undefined,
  catalogMap?: Map<string, StoreProductRecord>
): { cfg?: DecorationRenderConfig; imageUrl?: string | null; animated?: boolean } {
  if (!id || id === 'none') return {};
  const item = resolveDecorationItem(id, catalogMap);
  if (item) {
    return {
      cfg: item.renderConfig || {
        motif: item.animated ? 'orbit-dots' : 'zenith-ring',
        primary: '#6D5DF6',
        secondary: '#22D3EE',
        accent: '#C084FC',
        animation: item.animated ? 'spin' : 'none',
      },
      imageUrl: item.imageUrl,
      animated: item.animated,
    };
  }
  if (LEGACY_FRAME_CONFIGS[id]) {
    const cfg = LEGACY_FRAME_CONFIGS[id];
    return { cfg, animated: cfg.animation && cfg.animation !== 'none' };
  }
  return {};
}

function SingleFrameLayer({
  id,
  catalogMap,
}: {
  id: string;
  catalogMap?: Map<string, StoreProductRecord>;
}) {
  const uid = useId().replace(/:/g, '');
  const { cfg, imageUrl, animated } = getFrameConfig(id, catalogMap);

  if (imageUrl) {
    return (
      <img
        src={resolveApiUrl(imageUrl)}
        alt="Avatar decoration"
        referrerPolicy="no-referrer"
        className={`pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] object-contain z-10 ${
          animated ? 'nexora-anim-pulse' : ''
        }`}
      />
    );
  }

  if (!cfg) return null;

  const { primary, secondary, accent, motif } = cfg;
  const spinCls =
    cfg.animation === 'spin' || motif.includes('spin') || motif.includes('orbit') || motif.includes('radar') || motif.includes('gyro')
      ? 'nexora-spin-slow'
      : cfg.animation === 'pulse' || motif.includes('pulse') || motif.includes('breath')
      ? 'nexora-anim-pulse'
      : cfg.animation === 'float' || motif.includes('float')
      ? 'nexora-anim-float'
      : '';

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] z-10 ${spinCls}`}
    >
      <defs>
        <linearGradient id={`g_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={primary} />
          <stop offset="55%" stopColor={secondary} />
          <stop offset="100%" stopColor={accent} />
        </linearGradient>
      </defs>

      {/* Base circular rim tailored per motif */}
      {motif.includes('hex') || motif.includes('octagon') ? (
        <polygon
          points="50,5 89,27 89,73 50,95 11,73 11,27"
          fill="none"
          stroke={`url(#g_${uid})`}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      ) : motif.includes('double') || motif.includes('triple') || motif.includes('gyro') ? (
        <>
          <circle cx="50" cy="50" r="45" fill="none" stroke={`url(#g_${uid})`} strokeWidth="2.8" />
          <circle
            cx="50"
            cy="50"
            r="41"
            fill="none"
            stroke={accent}
            strokeWidth="1.2"
            strokeDasharray="10 6"
            opacity="0.85"
          />
        </>
      ) : motif.includes('dashed') || motif.includes('clock') || motif.includes('matrix') || motif.includes('rail') ? (
        <>
          <circle cx="50" cy="50" r="44" fill="none" stroke={primary} strokeWidth="2" opacity="0.45" />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke={`url(#g_${uid})`}
            strokeWidth="3.8"
            strokeDasharray="8 5"
            strokeLinecap="round"
          />
        </>
      ) : motif.includes('split') || motif.includes('arc') || motif.includes('crescent') ? (
        <>
          <path
            d="M 14 28 A 43 43 0 0 1 86 28"
            fill="none"
            stroke={primary}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M 86 72 A 43 43 0 0 1 14 72"
            fill="none"
            stroke={secondary}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="43" fill="none" stroke={accent} strokeWidth="1" opacity="0.35" />
        </>
      ) : (
        <circle cx="50" cy="50" r="44" fill="none" stroke={`url(#g_${uid})`} strokeWidth="3.5" />
      )}

      {/* Ornate motif accents */}
      {(motif.includes('crown') || motif.includes('wing') || motif.includes('crest') || motif.includes('petal')) && (
        <path
          d="M 32 11 L 41 4 L 50 10 L 59 4 L 68 11"
          fill="none"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {(motif.includes('diamond') || motif.includes('gem') || motif.includes('shard') || motif.includes('corner') || motif.includes('ice')) && (
        <>
          <polygon points="50,1 54,6 50,11 46,6" fill={secondary} />
          <polygon points="50,89 54,94 50,99 46,94" fill={primary} />
          <polygon points="1,50 6,46 11,50 6,54" fill={accent} />
          <polygon points="89,50 94,46 99,50 94,54" fill={secondary} />
        </>
      )}

      {(motif.includes('orbit') || motif.includes('dots') || motif.includes('star') || motif.includes('node') || motif.includes('twinkle') || motif.includes('comet') || motif.includes('meteor') || motif.includes('snow')) && (
        <>
          <circle cx="50" cy="6" r="3.4" fill={secondary} />
          <circle cx="94" cy="50" r="2.8" fill={accent} />
          <circle cx="50" cy="94" r="3.2" fill={primary} />
          <circle cx="15" cy="20" r="2" fill="#FFFFFF" opacity="0.9" />
        </>
      )}

      {(motif.includes('circuit') || motif.includes('beacon') || motif.includes('compass') || motif.includes('reticle')) && (
        <>
          <line x1="50" y1="2" x2="50" y2="11" stroke={secondary} strokeWidth="2.5" />
          <line x1="50" y1="89" x2="50" y2="98" stroke={secondary} strokeWidth="2.5" />
          <line x1="2" y1="50" x2="11" y2="50" stroke={accent} strokeWidth="2.5" />
          <line x1="89" y1="50" x2="98" y2="50" stroke={accent} strokeWidth="2.5" />
        </>
      )}
    </svg>
  );
}

export function AvatarFrameOverlay({
  decoration,
  frameId,
  animatedDecorationId,
  catalogMap,
}: {
  decoration?: AvatarDecorationId;
  frameId?: string | null;
  animatedDecorationId?: string | null;
  catalogMap?: Map<string, StoreProductRecord>;
}) {
  const staticId = frameId && frameId !== 'none' ? frameId : undefined;
  const animId = animatedDecorationId && animatedDecorationId !== 'none' ? animatedDecorationId : undefined;
  const fallbackId =
    !staticId && !animId && decoration && decoration !== 'none' ? String(decoration) : undefined;

  return (
    <>
      {staticId && <SingleFrameLayer id={staticId} catalogMap={catalogMap} />}
      {animId && animId !== staticId && <SingleFrameLayer id={animId} catalogMap={catalogMap} />}
      {fallbackId && <SingleFrameLayer id={fallbackId} catalogMap={catalogMap} />}
    </>
  );
}

export function ProfileBannerLayer({
  bannerItemId,
  customBannerUrl,
  fallbackGradientClass = 'from-[#2A2D38] via-[#1F2128] to-[#18191D]',
  catalogMap,
  children,
}: {
  bannerItemId?: string | null;
  customBannerUrl?: string | null;
  fallbackGradientClass?: string;
  catalogMap?: Map<string, StoreProductRecord>;
  children?: React.ReactNode;
}) {
  const uid = useId().replace(/:/g, '');
  const item = resolveDecorationItem(bannerItemId, catalogMap);
  const resolvedCustom = customBannerUrl ? resolveApiUrl(customBannerUrl) : null;
  const itemImg = item?.imageUrl ? resolveApiUrl(item.imageUrl) : null;
  const bannerImg = resolvedCustom || itemImg;
  const cfg = item?.renderConfig;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-r ${fallbackGradientClass} w-full h-full`}
      style={
        !bannerImg && cfg
          ? {
              background: `linear-gradient(135deg, ${cfg.primary}55 0%, #14161F 52%, ${cfg.secondary}44 100%)`,
            }
          : undefined
      }
    >
      {bannerImg ? (
        <img
          src={bannerImg}
          alt="Profile banner"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : cfg ? (
        <svg
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
        >
          <defs>
            <linearGradient id={`bg_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={cfg.primary} stopOpacity="0.65" />
              <stop offset="50%" stopColor={cfg.secondary} stopOpacity="0.35" />
              <stop offset="100%" stopColor={cfg.accent} stopOpacity="0.55" />
            </linearGradient>
          </defs>
          {(cfg.pattern || cfg.motif).includes('grid') || (cfg.pattern || cfg.motif).includes('matrix') ? (
            <g stroke={cfg.secondary} strokeOpacity="0.28" strokeWidth="1">
              <line x1="0" y1="30" x2="400" y2="30" />
              <line x1="0" y1="60" x2="400" y2="60" />
              <line x1="0" y1="90" x2="400" y2="90" />
              <line x1="80" y1="0" x2="40" y2="120" />
              <line x1="160" y1="0" x2="160" y2="120" />
              <line x1="240" y1="0" x2="240" y2="120" />
              <line x1="320" y1="0" x2="360" y2="120" />
            </g>
          ) : (cfg.pattern || cfg.motif).includes('mountain') || (cfg.pattern || cfg.motif).includes('city') ? (
            <>
              <path d="M0,120 L0,82 L55,54 L115,86 L190,42 L265,78 L335,48 L400,74 L400,120 Z" fill={`url(#bg_${uid})`} opacity="0.5" />
              <path d="M0,120 L0,96 L95,70 L175,102 L260,64 L340,94 L400,80 L400,120 Z" fill={cfg.primary} opacity="0.35" />
            </>
          ) : (cfg.pattern || cfg.motif).includes('orb') || (cfg.pattern || cfg.motif).includes('eclipse') || (cfg.pattern || cfg.motif).includes('ring') ? (
            <>
              <circle cx="290" cy="56" r="64" fill="none" stroke={cfg.secondary} strokeOpacity="0.35" strokeWidth="1.5" />
              <circle cx="290" cy="56" r="42" fill={cfg.primary} fillOpacity="0.24" stroke={cfg.accent} strokeOpacity="0.45" />
              <circle cx="110" cy="30" r="24" fill={cfg.secondary} fillOpacity="0.18" />
            </>
          ) : (
            <>
              <path d="M0,78 C95,30 190,112 310,48 C355,24 382,42 400,56 L400,120 L0,120 Z" fill={`url(#bg_${uid})`} opacity="0.55" />
              <path d="M0,45 C120,90 240,12 400,72" fill="none" stroke={cfg.accent} strokeOpacity="0.45" strokeWidth="2" />
            </>
          )}
          <circle cx="62" cy="24" r="2" fill="#FFFFFF" opacity="0.6" />
          <circle cx="195" cy="18" r="1.5" fill={cfg.accent} opacity="0.8" />
          <circle cx="348" cy="28" r="2" fill="#FFFFFF" opacity="0.55" />
        </svg>
      ) : null}
      {children}
    </div>
  );
}

export function ProfileEffectOverlay({
  profileEffectId,
  seasonalItemId,
  catalogMap,
}: {
  profileEffectId?: string | null;
  seasonalItemId?: string | null;
  catalogMap?: Map<string, StoreProductRecord>;
}) {
  const item =
    resolveDecorationItem(profileEffectId, catalogMap) ||
    resolveDecorationItem(seasonalItemId, catalogMap);
  if (!item) return null;

  if (item.imageUrl) {
    return (
      <img
        src={resolveApiUrl(item.imageUrl)}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-screen z-10"
      />
    );
  }

  const cfg = item.renderConfig;
  if (!cfg) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10" aria-hidden="true">
      <div
        className="absolute -top-12 -right-10 w-44 h-44 rounded-full blur-2xl opacity-30 nexora-anim-pulse"
        style={{ background: cfg.primary }}
      />
      <div
        className="absolute -bottom-10 -left-10 w-40 h-40 rounded-full blur-2xl opacity-25 nexora-anim-float"
        style={{ background: cfg.secondary }}
      />
      <div
        className="absolute inset-y-0 w-1/3 opacity-15 nexora-anim-sheen"
        style={{
          background: `linear-gradient(90deg, transparent, ${cfg.accent}, transparent)`,
        }}
      />
      <span
        className="absolute top-5 left-[18%] w-1.5 h-1.5 rounded-full nexora-anim-drift"
        style={{ backgroundColor: cfg.secondary }}
      />
      <span
        className="absolute top-12 left-[68%] w-1.5 h-1.5 rounded-full nexora-anim-drift"
        style={{ backgroundColor: cfg.accent, animationDelay: '1.3s' }}
      />
      <span
        className="absolute top-8 left-[45%] w-1 h-1 rounded-full nexora-anim-drift"
        style={{ backgroundColor: '#FFFFFF', animationDelay: '2.4s' }}
      />
    </div>
  );
}

export function ProfileBackgroundLayer({
  profileBackgroundId,
  profileBgUrl,
  catalogMap,
}: {
  profileBackgroundId?: string | null;
  profileBgUrl?: string | null;
  catalogMap?: Map<string, StoreProductRecord>;
}) {
  const item = resolveDecorationItem(profileBackgroundId, catalogMap);
  if (profileBgUrl) {
    return (
      <img
        src={resolveApiUrl(profileBgUrl)}
        alt=""
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
      />
    );
  }
  if (!item?.renderConfig) return null;
  const { primary, secondary, pattern } = item.renderConfig;
  const isDot = (pattern || '').includes('dot') || (pattern || '').includes('star');
  const isGrid = (pattern || '').includes('grid') || (pattern || '').includes('blueprint');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-30"
      style={{
        backgroundImage: isDot
          ? `radial-gradient(${secondary}55 1px, transparent 1px), radial-gradient(circle at 80% 20%, ${primary}33, transparent 55%)`
          : isGrid
          ? `linear-gradient(to right, ${secondary}22 1px, transparent 1px), linear-gradient(to bottom, ${secondary}22 1px, transparent 1px), radial-gradient(circle at 20% 20%, ${primary}28, transparent 55%)`
          : `radial-gradient(circle at 15% 15%, ${primary}38, transparent 50%), radial-gradient(circle at 85% 85%, ${secondary}32, transparent 50%)`,
        backgroundSize: isDot ? '18px 18px, 100% 100%' : isGrid ? '24px 24px, 24px 24px, 100% 100%' : '100% 100%',
      }}
    />
  );
}

export function getNameTypographyProps(
  effect?: NameEffectId,
  nameColorId?: string | null,
  usernameEffectId?: string | null,
  catalogMap?: Map<string, StoreProductRecord>
): { className: string; style?: React.CSSProperties } {
  const fxItem = resolveDecorationItem(usernameEffectId || (effect && effect !== 'none' ? effect : null), catalogMap);
  const colorItem = resolveDecorationItem(nameColorId, catalogMap);

  // Legacy CSS class if exact match and no dec_ override
  if (!fxItem && !colorItem) {
    if (effect && effect !== 'none') {
      return { className: `nexora-name-${effect}` };
    }
    return { className: 'text-white' };
  }

  if (fxItem?.renderConfig) {
    const c1 = colorItem?.renderConfig?.primary || fxItem.renderConfig.primary;
    const c2 = colorItem?.renderConfig?.secondary || fxItem.renderConfig.secondary;
    const c3 = fxItem.renderConfig.accent;
    return {
      className: 'nexora-text-gradient-flow',
      style: {
        backgroundImage: `linear-gradient(90deg, ${c1}, ${c2}, ${c3}, ${c1})`,
        filter: fxItem.renderConfig.motif === 'glow' || fxItem.renderConfig.motif === 'neon'
          ? `drop-shadow(0 0 8px ${c2}66)`
          : undefined,
      },
    };
  }

  if (colorItem?.renderConfig) {
    const { primary, secondary, motif } = colorItem.renderConfig;
    if (motif === 'solid' || primary === secondary) {
      return { className: '', style: { color: primary } };
    }
    return {
      className: 'nexora-text-gradient-static',
      style: {
        backgroundImage: `linear-gradient(90deg, ${primary}, ${secondary})`,
      },
    };
  }

  return { className: 'text-white' };
}

export function DecorationBadgeChip({
  badgeId,
  catalogMap,
  size = 'sm',
}: {
  badgeId: string;
  catalogMap?: Map<string, StoreProductRecord>;
  size?: 'xs' | 'sm' | 'md';
}) {
  const item = resolveDecorationItem(badgeId, catalogMap);
  const dim = size === 'xs' ? 'w-4 h-4' : size === 'md' ? 'w-6 h-6' : 'w-5 h-5';

  if (!item) {
    return (
      <span
        title={badgeId}
        className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#212329] border border-white/10 text-[10px] font-medium text-zinc-200"
      >
        {badgeId}
      </span>
    );
  }

  if (item.imageUrl) {
    return (
      <img
        src={resolveApiUrl(item.imageUrl)}
        alt={item.title}
        title={item.title}
        referrerPolicy="no-referrer"
        className={`${dim} object-contain shrink-0`}
      />
    );
  }

  const primary = item.renderConfig?.primary || '#6D5DF6';
  const secondary = item.renderConfig?.secondary || '#22D3EE';
  const glyph = item.renderConfig?.glyph || item.renderConfig?.motif || 'star';

  return (
    <span
      title={item.title}
      className={`inline-flex items-center justify-center ${dim} rounded-md border border-white/15 shrink-0`}
      style={{ background: `linear-gradient(135deg, ${primary}33, ${secondary}33)` }}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
        {glyph.includes('shield') || glyph.includes('check') ? (
          <path d="M12 2L4 5v6c0 5 3.4 9.6 8 11 4.6-1.4 8-6 8-11V5l-8-3z" fill={secondary} opacity="0.9" />
        ) : glyph.includes('crown') || glyph.includes('tiara') ? (
          <path d="M3 18h18v2H3v-2zm0-2l2-9 5 4 2-6 2 6 5-4 2 9H3z" fill={secondary} />
        ) : glyph.includes('bolt') ? (
          <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill={secondary} />
        ) : glyph.includes('crescent') ? (
          <path d="M15 3a9 9 0 1 0 6 15.7A7 7 0 0 1 15 3z" fill={secondary} />
        ) : glyph.includes('heart') ? (
          <path d="M12 21s-7-4.5-9-9a5.2 5.2 0 0 1 9-3.6A5.2 5.2 0 0 1 21 12c-2 4.5-9 9-9 9z" fill={primary} />
        ) : glyph.includes('diamond') || glyph.includes('gem') ? (
          <polygon points="12,2 21,12 12,22 3,12" fill={secondary} />
        ) : (
          <polygon
            points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6"
            fill={secondary}
          />
        )}
      </svg>
    </span>
  );
}

export function resolveChatThemeSurface(
  chatThemeId: string | null | undefined,
  catalogMap?: Map<string, StoreProductRecord>
): { className: string; style?: React.CSSProperties } {
  if (!chatThemeId || chatThemeId === 'obsidian') {
    return { className: 'bg-[#1B1C21]' };
  }
  const legacyMap: Record<string, string> = {
    violet_glow: 'bg-gradient-to-b from-[#1D1830] via-[#181822] to-[#141519]',
    cobalt_grid: 'bg-gradient-to-b from-[#131C2E] via-[#161923] to-[#12141B]',
    cyber_teal: 'bg-gradient-to-b from-[#10242A] via-[#151A22] to-[#12151B]',
    midnight_rose: 'bg-gradient-to-b from-[#251526] via-[#1A1621] to-[#131419]',
  };
  if (legacyMap[chatThemeId]) {
    return { className: legacyMap[chatThemeId] };
  }
  const item = resolveDecorationItem(chatThemeId, catalogMap);
  if (item?.renderConfig) {
    const { primary, secondary, pattern } = item.renderConfig;
    const hasGrid = (pattern || '').includes('grid') || (pattern || '').includes('blueprint');
    return {
      className: 'bg-[#161820]',
      style: {
        backgroundImage: hasGrid
          ? `linear-gradient(to right, ${secondary}12 1px, transparent 1px), linear-gradient(to bottom, ${secondary}12 1px, transparent 1px), radial-gradient(circle at 20% 10%, ${primary}28, transparent 50%), radial-gradient(circle at 85% 90%, ${secondary}22, transparent 50%)`
          : `radial-gradient(circle at 18% 8%, ${primary}2e, transparent 52%), radial-gradient(circle at 85% 88%, ${secondary}22, transparent 52%)`,
        backgroundSize: hasGrid ? '28px 28px, 28px 28px, 100% 100%, 100% 100%' : '100% 100%',
      },
    };
  }
  return { className: 'bg-[#1B1C21]' };
}

export function StoreItemThumbnail({ item }: { item: StoreProductRecord }) {
  if (item.imageUrl) {
    return (
      <img
        src={resolveApiUrl(item.imageUrl)}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="w-16 h-16 rounded-xl object-contain bg-[#111214] border border-white/10 p-1"
      />
    );
  }

  const cfg = item.renderConfig;
  if (item.category === 'avatar_frames' || item.category === 'animated_frames') {
    return (
      <div className="relative w-14 h-14 rounded-full bg-[#1D202A] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2C3144] to-[#161821]" />
        <SingleFrameLayer id={item.id} />
      </div>
    );
  }

  if (item.category === 'profile_banners' || item.category === 'animated_banners') {
    return (
      <div className="w-full h-16 rounded-xl overflow-hidden border border-white/10">
        <ProfileBannerLayer bannerItemId={item.id} />
      </div>
    );
  }

  if (item.category === 'profile_effects' || item.category === 'seasonal_decorations') {
    return (
      <div className="relative w-full h-16 rounded-xl overflow-hidden bg-[#14161F] border border-white/10 flex items-center justify-center">
        <ProfileEffectOverlay profileEffectId={item.id} />
        <span className="relative z-20 text-[11px] font-semibold text-white/90">
          {cfg?.season ? `${cfg.season} FX` : 'Card Effect'}
        </span>
      </div>
    );
  }

  if (item.category === 'name_effects' || item.category === 'name_colors') {
    const typo = getNameTypographyProps(
      item.grantNameEffect,
      item.category === 'name_colors' ? item.id : null,
      item.category === 'name_effects' ? item.id : null
    );
    return (
      <div className="w-full h-16 rounded-xl bg-[#111214] border border-white/10 flex items-center justify-center px-3">
        <span className={`font-display font-extrabold text-base truncate ${typo.className}`} style={typo.style}>
          NEXORA
        </span>
      </div>
    );
  }

  if (item.category === 'profile_backgrounds' || item.category === 'chat_themes') {
    const surface =
      item.category === 'chat_themes'
        ? resolveChatThemeSurface(item.id)
        : undefined;
    return (
      <div
        className={`relative w-full h-16 rounded-xl overflow-hidden border border-white/10 flex items-center justify-center ${
          surface ? surface.className : 'bg-[#14161E]'
        }`}
        style={surface?.style}
      >
        {item.category === 'profile_backgrounds' && (
          <ProfileBackgroundLayer profileBackgroundId={item.id} />
        )}
        <span className="relative z-10 text-[11px] font-medium text-zinc-200">
          {item.category === 'chat_themes' ? 'Chat Room Palette' : 'Profile Surface'}
        </span>
      </div>
    );
  }

  if (item.category === 'custom_badges') {
    return (
      <div className="w-full h-16 rounded-xl bg-[#111214] border border-white/10 flex items-center justify-center gap-2">
        <DecorationBadgeChip badgeId={item.id} size="md" />
      </div>
    );
  }

  return (
    <div
      className="w-14 h-14 rounded-2xl border border-white/15 flex items-center justify-center text-white font-display font-bold text-sm"
      style={{
        background: cfg
          ? `linear-gradient(135deg, ${cfg.primary}, ${cfg.secondary})`
          : 'linear-gradient(135deg, #6D5DF6, #22D3EE)',
      }}
    >
      {item.title.slice(0, 2).toUpperCase()}
    </div>
  );
}
