import { CARD_RARITY_META } from '../shared/cardCatalog';
import type { TradingCardDefinition } from '../types';

interface TradingCardGraphicProps {
  card: TradingCardDefinition;
  serialNumber?: number | null;
  compact?: boolean;
  selected?: boolean;
}

export function TradingCardGraphic({
  card,
  serialNumber,
  compact = false,
  selected = false,
}: TradingCardGraphicProps) {
  const rarityMeta = CARD_RARITY_META[card.rarity] || CARD_RARITY_META.common;

  return (
    <div
      style={{
        background: `linear-gradient(155deg, ${card.primaryColor}26 0%, #0D101B 48%, ${card.secondaryColor}2E 100%)`,
        boxShadow: selected
          ? `0 0 0 2px #22D3EE, 0 12px 28px ${rarityMeta.glow}`
          : `0 10px 24px ${rarityMeta.glow}`,
      }}
      className={`relative overflow-hidden rounded-2xl border ${rarityMeta.borderClass} ${
        compact ? 'p-2.5' : 'p-3.5'
      } transition-transform duration-150`}
    >
      {/* Bespoke geometric cosmic backdrop */}
      <svg
        viewBox="0 0 240 160"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id={`cg-${card.id}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor={card.accentColor} stopOpacity="0.55" />
            <stop offset="100%" stopColor={card.primaryColor} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="240" height="160" fill={`url(#cg-${card.id})`} />
        <circle cx="120" cy="70" r="56" fill="none" stroke={card.accentColor} strokeWidth="0.8" strokeDasharray="3 4" />
        <circle cx="120" cy="70" r="38" fill="none" stroke={card.primaryColor} strokeWidth="1" />
        <path d="M18 140 L120 22 L222 140 Z" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.9" />
      </svg>

      {/* Header metadata (clean unboxed text) */}
      <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider">
        <span className={rarityMeta.textClass}>{rarityMeta.label}</span>
        <span className="font-mono tabular-nums text-zinc-400">
          {serialNumber ? `#${String(serialNumber).padStart(3, '0')}` : card.code}
        </span>
      </div>

      {/* Central Emblem */}
      <div className={`relative z-10 flex items-center justify-center ${compact ? 'my-2.5' : 'my-4'}`}>
        <div
          style={{
            background: `linear-gradient(135deg, ${card.primaryColor}, ${card.secondaryColor})`,
            boxShadow: `0 0 22px ${card.accentColor}55`,
          }}
          className={`flex items-center justify-center rounded-2xl border border-white/25 ${
            compact ? 'h-10 w-10 text-xl' : 'h-16 w-16 text-3xl'
          }`}
        >
          <span>{card.glyph}</span>
        </div>
      </div>

      {/* Title & Category */}
      <div className="relative z-10 text-center">
        <h4 className={`truncate font-bold text-white ${compact ? 'text-xs' : 'text-sm'}`}>
          {card.title}
        </h4>
        {!compact && (
          <p className="mt-0.5 truncate text-[11px] text-zinc-300">{card.subtitle}</p>
        )}
        <div className="mt-1.5 text-[10px] capitalize text-zinc-400">
          {card.category.replace('_', ' ')}
          {card.maxSupply !== null && !compact ? ` · ${card.claimedCount}/${card.maxSupply}` : ''}
        </div>
      </div>
    </div>
  );
}
