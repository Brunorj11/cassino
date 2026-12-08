import { useState } from 'react';
import { Crown, Dice5, Flame, Gem, Rocket, Spade, Sparkles, Shield } from 'lucide-react';
import type { DemoGame } from '../types/platform';

interface GameArtworkProps {
  game: DemoGame;
  className?: string;
}

const THEME_CLASSES: Record<DemoGame['accentTheme'], string> = {
  gold: 'from-[#1D1709] via-[#131722] to-[#0B0E16] border-amber-500/20',
  blue: 'from-[#0C1936] via-[#101626] to-[#0B0E16] border-blue-500/25',
  crimson: 'from-[#280D14] via-[#151520] to-[#0B0E16] border-rose-500/25',
  emerald: 'from-[#0A221A] via-[#101722] to-[#0B0E16] border-emerald-500/25',
};

const ICON_COLOR: Record<DemoGame['accentTheme'], string> = {
  gold: 'text-amber-400',
  blue: 'text-blue-400',
  crimson: 'text-rose-400',
  emerald: 'text-emerald-400',
};

export function GameArtwork({ game, className = '' }: GameArtworkProps) {
  const [imgError, setImgError] = useState(false);

  if (game.thumbnailUrl && !imgError) {
    return (
      <img
        src={game.thumbnailUrl}
        alt={game.title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const renderEmblem = () => {
    switch (game.engineType) {
      case 'crash':
        return <Rocket className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />;
      case 'dice':
        return <Dice5 className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />;
      case 'cards':
        return <Spade className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />;
      case 'mines':
        return <Gem className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />;
      case 'roulette':
        return <Shield className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />;
      default:
        return game.accentTheme === 'crimson' ? (
          <Flame className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />
        ) : (
          <Crown className={`w-10 h-10 ${ICON_COLOR[game.accentTheme]}`} />
        );
    }
  };

  return (
    <div
      className={`relative w-full h-full bg-gradient-to-br ${THEME_CLASSES[game.accentTheme]} flex flex-col items-center justify-center overflow-hidden ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
        aria-hidden="true"
      >
        <circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" strokeWidth="0.8" className="text-amber-300" />
        <circle cx="60" cy="60" r="32" fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="3 3" className="text-blue-300" />
        <path d="M60 10 L60 22 M60 98 L60 110 M10 60 L22 60 M98 60 L110 60" stroke="currentColor" strokeWidth="0.8" className="text-amber-400" />
      </svg>
      <div className="relative z-10 flex flex-col items-center gap-1.5 px-2 text-center">
        <div className="w-14 h-14 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-center shadow-inner">
          {renderEmblem()}
        </div>
        <span className="text-[10px] font-mono tracking-wider text-slate-300/80 uppercase flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5 text-amber-400" />
          Demo
        </span>
      </div>
    </div>
  );
}
