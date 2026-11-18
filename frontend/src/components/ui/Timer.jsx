import React from 'react';
import { Clock } from 'lucide-react';

export default function Timer({ secondsLeft = 300 }) {
  const safeSeconds = Math.max(0, Number(secondsLeft) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  const formatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  const isLow = safeSeconds <= 15;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        backgroundColor: 'var(--surface)',
        color: 'var(--ink)',
        border: `2px solid ${isLow ? 'var(--team-orange)' : 'var(--tile-empty)'}`,
        borderRadius: 'var(--radius-base)',
        boxShadow: 'var(--shadow-flat)',
        padding: '8px 16px',
        fontSize: 'var(--text-host-score)',
        fontWeight: 800
      }}
    >
      <Clock size={28} strokeWidth={2.5} />
      <span>{formatted}</span>
    </div>
  );
}