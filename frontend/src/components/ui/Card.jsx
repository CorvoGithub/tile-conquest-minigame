import React from 'react';

const TEAM_BORDER_MAP = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

export default function Card({ children, team = null, padding = 24, style = {} }) {
  const borderColor = team ? TEAM_BORDER_MAP[team] : 'var(--tile-empty)';

  return (
    <div
      style={{
        backgroundColor: 'var(--surface)',
        borderRadius: 'var(--radius-base)',
        boxShadow: 'var(--shadow-flat)',
        border: `2px solid ${borderColor}`,
        padding: `${padding}px`,
        ...style
      }}
    >
      {children}
    </div>
  );
}