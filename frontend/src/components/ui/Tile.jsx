import React from 'react';
import { motion } from 'framer-motion';
import { Shield, ShieldOff, Zap, Bomb, Repeat, Sparkles } from 'lucide-react';
import { audioPlayer } from '../../utils/audioPlayer.js';

const TEAM_COLOR_MAP = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

const POWERUP_ICON_MAP = {
  double: Zap,
  blast: Bomb,
  swap: Repeat,
  overload: ShieldOff
};

export default function Tile({
  owner = null,
  label = '',
  shielded = false,
  selectable = false,
  dimmed = false,
  highlight = null, // 'claimed' | 'powerup' | 'shield_break' | null
  powerupType = null, // 'double' | 'blast' | 'swap' | 'overload' | null
  onClick = null
}) {
  const isClaimed = Boolean(owner && TEAM_COLOR_MAP[owner]);
  const backgroundColor = isClaimed ? TEAM_COLOR_MAP[owner] : 'var(--tile-empty)';
  const textColor = isClaimed ? 'var(--surface)' : 'var(--ink-soft)';

  const isHighlighted =
    highlight === 'claimed' || highlight === 'powerup' || highlight === 'shield_break';
  const PowerIcon = powerupType ? POWERUP_ICON_MAP[powerupType] || Sparkles : null;

  const handleTileClick = () => {
    if (!selectable || !onClick) return;
    audioPlayer.playClick();
    onClick();
  };

  let borderStyle = '2px solid transparent';
  if (highlight === 'powerup' || highlight === 'shield_break' || (selectable && powerupType)) {
    borderStyle = '3px solid var(--team-orange)';
  } else if (highlight === 'claimed' || selectable) {
    borderStyle = '3px solid var(--ink)';
  }

  return (
    <motion.div
      key={`${owner || 'empty'}-${shielded ? 'sh' : 'un'}-${highlight || 'normal'}`}
      initial={
        highlight === 'powerup' || highlight === 'shield_break'
          ? { scale: 0.65, rotate: -8 }
          : highlight === 'claimed' || isClaimed
          ? { scale: 0.78 }
          : false
      }
      animate={
        highlight === 'powerup' || highlight === 'shield_break'
          ? { scale: [0.65, 1.18, 1], rotate: [-8, 8, 0] }
          : highlight === 'claimed'
          ? { scale: [0.78, 1.14, 1] }
          : { scale: 1, rotate: 0 }
      }
      whileHover={selectable ? { scale: 1.06 } : undefined}
      whileTap={selectable ? { scale: 0.92 } : undefined}
      transition={{ duration: isHighlighted ? 0.38 : 0.16 }}
      onClick={handleTileClick}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-label={
        isClaimed
          ? `Tile ${label} owned by ${owner} team${shielded ? ' (shielded)' : ''}`
          : `Unclaimed tile ${label}`
      }
      style={{
        width: '100%',
        aspectRatio: '1 / 1',
        borderRadius: 'var(--radius-tile)',
        backgroundColor,
        color: textColor,
        border: borderStyle,
        boxShadow: 'var(--shadow-flat)',
        opacity: dimmed ? 0.32 : 1,
        filter: dimmed ? 'grayscale(35%)' : 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2px',
        fontSize: 'var(--text-label)',
        fontWeight: 800,
        cursor: selectable ? 'pointer' : dimmed ? 'not-allowed' : 'default',
        userSelect: 'none',
        position: 'relative',
        zIndex: isHighlighted || selectable ? 2 : 1
      }}
    >
      <span>{label}</span>
      {highlight === 'shield_break' ? (
        <ShieldOff size={15} strokeWidth={3} />
      ) : isHighlighted && PowerIcon ? (
        <PowerIcon size={15} strokeWidth={3} />
      ) : (
        shielded && isClaimed && <Shield size={14} strokeWidth={3} />
      )}
    </motion.div>
  );
}