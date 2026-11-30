import React from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { audioPlayer } from '../../utils/audioPlayer.js';

const TEAM_COLOR_MAP = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

export default function Button({
  children,
  onClick,
  type = 'button',
  variant = 'answer',
  team = 'blue',
  letter = '',
  feedback = null,
  disabled = false,
  fullWidth = true,
  playClickSound = true,
  style = {}
}) {
  const isPrimary = variant === 'primary';
  const isAnswer = variant === 'answer';

  let backgroundColor = 'var(--surface)';
  let textColor = 'var(--ink)';
  let borderColor = 'var(--tile-empty)';

  if (isPrimary) {
    backgroundColor = TEAM_COLOR_MAP[team] || 'var(--team-blue)';
    textColor = 'var(--surface)';
    borderColor = backgroundColor;
  } else if (feedback === 'correct') {
    backgroundColor = 'var(--surface)';
    textColor = 'var(--ink)';
    borderColor = 'var(--team-teal)';
  } else if (feedback === 'wrong') {
    backgroundColor = 'var(--surface)';
    textColor = 'var(--ink)';
    borderColor = 'var(--ink)';
  }

  const baseStyle = {
    width: fullWidth ? '100%' : 'auto',
    minHeight: 'clamp(48px, 6dvh, 64px)',
    padding: 'clamp(10px, 1.4dvh, 16px) clamp(14px, 2vw, 24px)',
    borderRadius: 'var(--radius-base)',
    boxShadow: 'var(--shadow-flat)',
    border: `2px solid ${borderColor}`,
    backgroundColor,
    color: textColor,
    fontSize: 'var(--text-answer-btn)',
    fontWeight: isPrimary ? 800 : 600,
    lineHeight: 1.25,
    whiteSpace: 'normal',
    display: 'flex',
    alignItems: 'center',
    justifyContent: isAnswer ? 'space-between' : 'center',
    gap: '12px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled && !feedback ? 0.6 : 1,
    textAlign: 'left',
    ...style
  };

  const handleClick = (e) => {
    if (disabled) return;
    if (playClickSound) {
      audioPlayer.playClick();
    }
    if (onClick) {
      onClick(e);
    }
  };

  return (
    <motion.button
      type={type}
      onClick={handleClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { y: 4 }}
      transition={{ duration: 0.08 }}
      style={baseStyle}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
        {letter && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 'clamp(32px, 4.5vw, 40px)',
              height: 'clamp(32px, 4.5vw, 40px)',
              borderRadius: 'var(--radius-base)',
              backgroundColor: 'var(--bg)',
              color: 'var(--ink)',
              fontSize: 'var(--text-label)',
              fontWeight: 800,
              flexShrink: 0
            }}
          >
            {letter}
          </span>
        )}
        <span style={{ wordBreak: 'break-word' }}>{children}</span>
      </span>

      {feedback === 'correct' && (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--team-teal)',
            fontSize: 'var(--text-label)',
            fontWeight: 800,
            flexShrink: 0
          }}
        >
          <Check size={20} strokeWidth={3} />
          <span>Correct!</span>
        </span>
      )}

      {feedback === 'wrong' && (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--ink)',
            fontSize: 'var(--text-label)',
            fontWeight: 800,
            flexShrink: 0
          }}
        >
          <X size={20} strokeWidth={3} />
          <span>Try again</span>
        </span>
      )}
    </motion.button>
  );
}