import React from 'react';
import { Users } from 'lucide-react';

const TEAM_META = {
  blue: { label: 'Blue Team', color: 'var(--team-blue)' },
  orange: { label: 'Orange Team', color: 'var(--team-orange)' },
  purple: { label: 'Purple Team', color: 'var(--team-purple)' },
  teal: { label: 'Teal Team', color: 'var(--team-teal)' }
};

export default function TeamBadge({ team = 'blue', count = null, showIcon = false, style = {} }) {
  const meta = TEAM_META[team] || TEAM_META.blue;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        backgroundColor: meta.color,
        color: 'var(--surface)',
        borderRadius: 'var(--radius-base)',
        boxShadow: 'var(--shadow-flat)',
        padding: '8px 16px',
        fontSize: 'var(--text-label)',
        fontWeight: 800,
        ...style
      }}
    >
      {showIcon && <Users size={18} strokeWidth={2.5} />}
      <span>{meta.label}</span>
      {count !== null && <span>({count})</span>}
    </div>
  );
}