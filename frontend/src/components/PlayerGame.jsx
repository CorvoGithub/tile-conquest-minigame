import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { audioPlayer } from '../utils/audioPlayer.js';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';

const TEAM_COLOR_VAR = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

const TEAM_NAMES = {
  blue: 'Blue Team',
  orange: 'Orange Team',
  purple: 'Purple Team',
  teal: 'Teal Team'
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const KEY_TO_INDEX = {
  a: 0,
  '1': 0,
  b: 1,
  '2': 1,
  c: 2,
  '3': 2,
  d: 3,
  '4': 3
};

export default function PlayerGame({
  team = 'blue',
  playerName = 'Group 1',
  tileCount = 0,
  correctCount = 0,
  question = null,
  answerFeedback = null,
  isReconnecting = false,
  onSubmitAnswer
}) {
  const [pendingIndex, setPendingIndex] = useState(null);

  useEffect(() => {
    setPendingIndex(null);
  }, [question?.id]);

  const teamBg = TEAM_COLOR_VAR[team] || 'var(--team-blue)';
  const teamLabel = TEAM_NAMES[team] || 'Blue Team';

  const isLocked = answerFeedback !== null || pendingIndex !== null || isReconnecting;

  const handleSelectOption = useCallback(
    (idx, fromKeyboard = false) => {
      if (isLocked || !question || idx < 0 || idx >= question.options.length) return;
      if (fromKeyboard) {
        audioPlayer.playClick();
      }
      setPendingIndex(idx);
      if (onSubmitAnswer) {
        onSubmitAnswer({ questionId: question.id, optionIndex: idx });
      }
    },
    [isLocked, onSubmitAnswer, question]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const idx = KEY_TO_INDEX[e.key.toLowerCase()];
      if (typeof idx === 'number') {
        e.preventDefault();
        handleSelectOption(idx, true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectOption]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '16px'
      }}
    >
      {/* Top Team Color Bar */}
      <header
        style={{
          flexShrink: 0,
          backgroundColor: teamBg,
          color: 'var(--surface)',
          borderRadius: 'var(--radius-base)',
          boxShadow: 'var(--shadow-flat)',
          padding: '16px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <p
            style={{
              fontSize: 'var(--text-answer-btn)',
              fontWeight: 800
            }}
          >
            {playerName} ({teamLabel}){isReconnecting ? ' (Reconnecting...)' : ''}
          </p>
          <p
            style={{
              fontSize: 'var(--text-label)',
              fontWeight: 600
            }}
          >
            Discuss together on your laptop • Click or press A, B, C, D
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
              borderRadius: 'var(--radius-base)',
              padding: '8px 16px',
              fontSize: 'var(--text-label)',
              fontWeight: 800
            }}
          >
            Tiles: {tileCount}
          </div>

          <div
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
              borderRadius: 'var(--radius-base)',
              padding: '8px 16px',
              fontSize: 'var(--text-label)',
              fontWeight: 800
            }}
          >
            Correct: {correctCount}
          </div>
        </div>
      </header>

      {/* Full Unclipped Question / Dialogue Prompt Card */}
      {question ? (
        <Card
          team={team}
          padding={24}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <p
            style={{
              width: '100%',
              fontSize: 'var(--text-phone-question)',
              fontWeight: 800,
              color: 'var(--ink)',
              lineHeight: 1.25,
              whiteSpace: 'pre-line',
              overflowWrap: 'break-word'
            }}
          >
            {question.prompt}
          </p>
        </Card>
      ) : (
        <Card
          padding={24}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <p
            style={{
              fontSize: 'var(--text-answer-btn)',
              fontWeight: 600,
              color: 'var(--ink-soft)'
            }}
          >
            Loading question...
          </p>
        </Card>
      )}

      {/* 2x2 Answer Grid (A, B, C, D) */}
      {question && (
        <div
          style={{
            flexShrink: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '16px'
          }}
        >
          {question.options.map((optionText, idx) => {
            let buttonFeedback = null;
            if (answerFeedback && answerFeedback.selectedIndex === idx) {
              buttonFeedback = answerFeedback.correct ? 'correct' : 'wrong';
            }

            return (
              <Button
                key={`${question.id}-${idx}`}
                variant="answer"
                letter={OPTION_LETTERS[idx] || ''}
                feedback={buttonFeedback}
                disabled={isLocked}
                onClick={() => handleSelectOption(idx, false)}
              >
                {optionText}
              </Button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}