import React from 'react';
import { motion } from 'framer-motion';

const TEAM_COLOR_MAP = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

export default function Tile({ owner = null, label = '' }) {
  const isClaimed = Boolean(owner && TEAM_COLOR_MAP[owner]);
  const backgroundColor = isClaimed ? TEAM_COLOR_MAP[owner] : 'var(--tile-empty)';
  const textColor = isClaimed ? 'var(--surface)' : 'var(--ink-soft)';

  return (
    <motion.div
      key={owner || 'empty'}
      initial={isClaimed ? { scale: 0.84 } : false}
      animate={{ scale: 1 }}
      transition={{ duration: 0.15 }}
      aria-label={isClaimed ? `Tile owned by ${owner} team` : 'Unclaimed tile'}
      style={{
        width: '100%',
        aspectRatio: '1 / 1',
        borderRadius: 'var(--radius-tile)',
        backgroundColor,
        color: textColor,
        boxShadow: 'var(--shadow-flat)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 'var(--text-label)',
        fontWeight: 800,
        userSelect: 'none'
      }}
    >
      {label}
    </motion.div>
  );
}