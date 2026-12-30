import React from 'react';
import { Nfc } from 'lucide-react';
import type { CardSkin } from '../../data/cardSkins.ts';

interface BankCardVisualProps {
  skin: CardSkin;
  last4?: string;
  label?: string;
  subtitle?: string;
  balanceLabel?: string;
  compact?: boolean;
  selected?: boolean;
  showContactlessPulse?: boolean;
  className?: string;
}

function CardPatternOverlay({ pattern, isDarkText }: { pattern: CardSkin['pattern']; isDarkText: boolean }) {
  const stroke = isDarkText ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)';
  const fill = isDarkText ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)';

  if (pattern === 'waves') {
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 320 200"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M-20 140 C 70 80, 150 180, 340 100 L 340 220 L -20 220 Z" fill={fill} />
        <path d="M-20 165 C 85 110, 190 210, 340 135" fill="none" stroke={stroke} strokeWidth="2" />
        <path d="M-20 40 C 90 10, 210 90, 340 25" fill="none" stroke={stroke} strokeWidth="1.5" />
      </svg>
    );
  }
  if (pattern === 'grid') {
    return (
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: `linear-gradient(${stroke} 1px, transparent 1px), linear-gradient(90deg, ${stroke} 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
        }}
        aria-hidden="true"
      />
    );
  }
  if (pattern === 'diagonal') {
    return (
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: `repeating-linear-gradient(135deg, ${fill}, ${fill} 12px, transparent 12px, transparent 28px)`,
        }}
        aria-hidden="true"
      />
    );
  }
  if (pattern === 'orb') {
    return (
      <>
        <div
          className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full blur-2xl"
          style={{ backgroundColor: fill, opacity: 1 }}
        />
        <div
          className="pointer-events-none absolute -bottom-10 -left-8 h-28 w-28 rounded-full blur-xl"
          style={{ backgroundColor: fill, opacity: 0.9 }}
        />
      </>
    );
  }
  if (pattern === 'banknote') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Stylized Indonesian Rp 100.000 banknote guilloche & border motif */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 320 200"
          preserveAspectRatio="none"
        >
          <rect
            x="8"
            y="8"
            width="304"
            height="184"
            rx="12"
            fill="none"
            stroke="rgba(255,228,230,0.28)"
            strokeWidth="1.5"
            strokeDasharray="6 3"
          />
          <circle cx="240" cy="100" r="68" fill="rgba(255,241,242,0.08)" />
          <circle cx="240" cy="100" r="52" fill="none" stroke="rgba(255,228,230,0.18)" strokeWidth="1.2" />
          <circle cx="240" cy="100" r="36" fill="none" stroke="rgba(255,228,230,0.16)" strokeWidth="1" />
          <path d="M-10 150 Q 80 110, 170 155 T 340 130 L 340 210 L -10 210 Z" fill="rgba(136,19,55,0.28)" />
          <path d="M-10 165 Q 80 128, 170 170 T 340 148" fill="none" stroke="rgba(254,205,211,0.22)" strokeWidth="1.5" />
        </svg>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-3xl font-black tracking-tighter text-rose-100/18 sm:text-4xl">
          100.000
        </div>
        <div className="absolute left-3 top-3 h-2 w-2 rounded-full border border-rose-100/40" />
        <div className="absolute right-3 top-3 h-2 w-2 rounded-full border border-rose-100/40" />
        <div className="absolute bottom-3 left-3 h-2 w-2 rounded-full border border-rose-100/40" />
      </div>
    );
  }
  if (pattern === 'metallic') {
    return (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(125deg, rgba(255,255,255,0.22) 0%, transparent 32%, rgba(255,255,255,0.08) 54%, transparent 72%)',
        }}
        aria-hidden="true"
      />
    );
  }
  return null;
}

function EmvChip({ tone, compact }: { tone: 'gold' | 'silver'; compact?: boolean }) {
  const grad =
    tone === 'gold'
      ? 'from-amber-200 via-yellow-300 to-amber-500 border-amber-700/40'
      : 'from-slate-100 via-slate-200 to-slate-400 border-slate-500/40';
  return (
    <div
      className={`relative rounded-[5px] border bg-gradient-to-br shadow-inner ${grad} ${
        compact ? 'h-5 w-7' : 'h-7 w-9'
      }`}
      aria-hidden="true"
    >
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-black/20" />
      <div className="absolute inset-y-0 left-1/3 w-px bg-black/20" />
      <div className="absolute inset-y-0 right-1/3 w-px bg-black/20" />
    </div>
  );
}

function NetworkBadge({ network, isDarkText, compact }: { network: CardSkin['network']; isDarkText: boolean; compact?: boolean }) {
  if (network === 'Mastercard') {
    return (
      <div className="flex items-center" aria-label="Mastercard">
        <span className={`${compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} rounded-full bg-[#eb001b] opacity-90`} />
        <span className={`${compact ? 'h-3.5 w-3.5 -ml-1.5' : 'h-4.5 w-4.5 -ml-2'} rounded-full bg-[#f79e1b] opacity-90`} />
      </div>
    );
  }
  return (
    <span
      className={`rounded font-mono font-bold tracking-wider ${
        compact ? 'px-1 py-0.5 text-[8px]' : 'px-1.5 py-0.5 text-[9px]'
      } ${
        isDarkText
          ? 'bg-black/10 text-slate-900'
          : 'bg-white/20 text-white backdrop-blur-xs'
      }`}
    >
      {network}
    </span>
  );
}

export const BankCardVisual: React.FC<BankCardVisualProps> = ({
  skin,
  last4,
  label,
  subtitle,
  balanceLabel,
  compact = false,
  selected = false,
  showContactlessPulse = false,
  className = '',
}) => {
  const isDarkText = skin.textTone === 'dark';
  const digits = last4 || skin.defaultLast4;

  return (
    <div
      className={`wallet-card-sheen relative aspect-[1.58/1] w-full overflow-hidden rounded-2xl bg-gradient-to-br select-none ${skin.gradientClass} ${
        isDarkText ? 'text-slate-900' : 'text-white'
      } ${
        selected
          ? 'ring-3 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-[#0b1120] shadow-lg'
          : 'shadow-md shadow-slate-900/15 dark:shadow-black/40'
      } ${compact ? 'p-3' : 'p-4 sm:p-5'} ${className}`}
    >
      <CardPatternOverlay pattern={skin.pattern} isDarkText={isDarkText} />

      <div className="relative flex h-full flex-col justify-between">
        {/* Top Row: Bank Brand & Tier/Network */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p
              className={`truncate font-extrabold tracking-tight ${
                compact ? 'text-xs' : 'text-sm sm:text-base'
              }`}
            >
              {skin.bank}
            </p>
            {(subtitle || skin.tier) && (
              <p
                className={`truncate opacity-80 ${
                  compact ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                {subtitle || skin.tier}
              </p>
            )}
          </div>
          <div className="relative flex items-center gap-1 shrink-0">
            {showContactlessPulse && (
              <span className="absolute -inset-1.5 rounded-full bg-white/30 animate-ping" />
            )}
            <Nfc className={compact ? 'h-3.5 w-3.5 opacity-85' : 'h-4 w-4 opacity-85'} />
          </div>
        </div>

        {/* Middle Row: EMV Chip or Balance */}
        <div className="flex items-center justify-between gap-2">
          {skin.id === 'cash_100k' ? (
            <div
              className={`inline-flex items-center gap-1 rounded-md border border-rose-200/40 bg-rose-950/30 font-mono font-extrabold tracking-tight text-rose-50 backdrop-blur-xs ${
                compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[11px]'
              }`}
            >
              <span>Rp 100.000</span>
            </div>
          ) : skin.type === 'ewallet' || skin.type === 'tunai' ? (
            <div
              className={`rounded-md font-mono font-bold uppercase tracking-wider opacity-90 ${
                compact ? 'bg-white/20 px-1.5 py-0.5 text-[8px]' : 'bg-white/20 px-2 py-0.5 text-[10px]'
              }`}
            >
              {skin.type === 'tunai' ? 'CASH' : skin.name.split(' ')[0]}
            </div>
          ) : (
            <EmvChip tone={skin.chipTone} compact={compact} />
          )}

          {balanceLabel && (
            <p
              className={`font-mono font-bold tabular-nums tracking-tight ${
                compact ? 'text-xs' : 'text-sm sm:text-lg'
              }`}
            >
              {balanceLabel}
            </p>
          )}
        </div>

        {/* Bottom Row: Card digits & Network Badge */}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            {label && !compact && (
              <p className="truncate text-[10px] font-medium opacity-75">{label}</p>
            )}
            <p
              className={`font-mono font-semibold tracking-widest tabular-nums opacity-95 ${
                compact ? 'text-[10px]' : 'text-xs'
              }`}
            >
              {skin.id === 'cash_100k'
                ? 'SERATUS RIBU RUPIAH'
                : skin.type === 'tunai'
                  ? 'UANG TUNAI'
                  : `•••• ${digits}`}
            </p>
          </div>
          <NetworkBadge network={skin.network} isDarkText={isDarkText} compact={compact} />
        </div>
      </div>
    </div>
  );
};
