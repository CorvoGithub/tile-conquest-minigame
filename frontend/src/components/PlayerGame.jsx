import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Volume2, Zap, Bomb, Repeat, Shield, ShieldOff, Sparkles, Flame } from 'lucide-react';
import { audioPlayer } from '../utils/audioPlayer.js';
import { playTileMoveSound } from '../utils/powerupAudio.js';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import Tile from './ui/Tile.jsx';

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

const POWERUP_META = {
  double: {
    title: 'DOUBLE TILE!',
    instruction: 'Tap any highlighted tile to claim 1 extra tile!',
    color: 'var(--team-teal)',
    Icon: Zap
  },
  blast: {
    title: 'TILE BLAST!',
    instruction: 'Tap a highlighted rival tile to blast it (or break its shield)!',
    color: 'var(--team-orange)',
    Icon: Bomb
  },
  swap: {
    title: 'LEADER SWAP!',
    instruction: 'Tap a 1st-place tile to steal it (or break its shield)!',
    color: 'var(--team-purple)',
    Icon: Repeat
  },
  overload: {
    title: 'SHIELD OVERLOAD!',
    instruction: 'All 36 tiles locked — every shield on the board shattered!',
    color: 'var(--team-orange)',
    Icon: ShieldOff
  }
};

const POWERUP_GUIDE_ITEMS = [
  {
    key: 'double',
    name: 'Double Tile (×2)',
    desc: 'Pick 1 extra tile to claim for free!',
    color: 'var(--team-teal)',
    Icon: Zap
  },
  {
    key: 'blast',
    name: 'Tile Blast (×2)',
    desc: 'Blast up to 2 rival tiles (or break shields)!',
    color: 'var(--team-orange)',
    Icon: Bomb
  },
  {
    key: 'swap',
    name: 'Leader Swap (×2)',
    desc: 'Take 1 tile from 1st place (or break its shield)!',
    color: 'var(--team-purple)',
    Icon: Repeat
  }
];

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

function stripEmojis(text) {
  return text.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
}

export default function PlayerGame({
  team = 'blue',
  playerName = 'Group 1',
  tileCount = 0,
  correctCount = 0,
  streak = 0,
  tiles = Array(36).fill(null),
  shieldedTiles = Array(36).fill(false),
  question = null,
  answerFeedback = null,
  pickState = null,
  isReconnecting = false,
  isMuted = false,
  onSubmitAnswer,
  onPickTile,
  onDismissReveal
}) {
  const [pendingIndex, setPendingIndex] = useState(null);
  const [submittingTile, setSubmittingTile] = useState(false);

  useEffect(() => {
    setPendingIndex(null);
  }, [question?.id]);

  useEffect(() => {
    setSubmittingTile(false);
  }, [
    pickState?.mode,
    pickState?.powerupType,
    pickState?.picksLeft,
    pickState?.promptBanner?.id,
    pickState?.reveal?.id
  ]);

  const promptBanner = pickState?.promptBanner || null;
  useEffect(() => {
    if (!promptBanner) return;
    playTileMoveSound({
      powerup: promptBanner.powerup,
      isSteal: false,
      isMuted
    });
  }, [promptBanner?.id, isMuted]);

  const reveal = pickState?.reveal || null;
  useEffect(() => {
    if (!reveal) return;
    playTileMoveSound({
      powerup: reveal.powerup,
      isSteal: reveal.isSteal,
      shieldBroken: reveal.shieldBroken,
      shieldOverload: reveal.shieldOverload,
      isMuted
    });
  }, [reveal?.id, isMuted]);

  const teamBg = TEAM_COLOR_VAR[team] || 'var(--team-blue)';
  const teamLabel = TEAM_NAMES[team] || 'Blue Team';

  const isLocked =
    answerFeedback !== null ||
    pendingIndex !== null ||
    pickState !== null ||
    isReconnecting;

  const handleSpeakPrompt = () => {
    if (!question || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleanText = stripEmojis(question.prompt).replace(/___/g, 'blank');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'en-US';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };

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

  const handleChooseTile = (idx) => {
    if (!pickState || reveal || submittingTile || !onPickTile) return;
    setSubmittingTile(true);
    onPickTile(idx);
  };

  // Compute exact set of do-able target indices (rival tiles are always targetable:
  // hitting an unshielded tile steals/blasts it; hitting a shielded tile breaks its shield!)
  const doableSet = useMemo(() => {
    if (!pickState || reveal || submittingTile) {
      return new Set();
    }

    const empty = [];
    const rivals = [];
    const rivalCounts = {};

    for (let i = 0; i < tiles.length; i += 1) {
      const owner = tiles[i];
      if (owner === null) {
        empty.push(i);
      } else if (owner !== team) {
        rivals.push(i);
        rivalCounts[owner] = (rivalCounts[owner] || 0) + 1;
      }
    }

    if (pickState.mode === 'powerup' && pickState.powerupType) {
      const ptype = pickState.powerupType;
      if (ptype === 'double') {
        return new Set(empty.length > 0 ? empty : rivals);
      }
      if (ptype === 'blast') {
        return new Set(rivals.length > 0 ? rivals : empty);
      }
      if (ptype === 'swap') {
        const scoresList = Object.values(rivalCounts);
        if (scoresList.length > 0) {
          const maxRival = Math.max(...scoresList);
          const leaderTiles = [];
          for (let i = 0; i < tiles.length; i += 1) {
            const owner = tiles[i];
            if (owner && owner !== team && rivalCounts[owner] === maxRival) {
              leaderTiles.push(i);
            }
          }
          if (leaderTiles.length > 0) {
            return new Set(leaderTiles);
          }
        }
        return new Set(rivals.length > 0 ? rivals : empty);
      }
    }

    if (pickState.mode === 'steal') {
      return new Set(rivals.length > 0 ? rivals : empty);
    }

    return new Set(empty.length > 0 ? empty : rivals);
  }, [pickState, reveal, submittingTile, tiles, team]);

  const isPickingActive = Boolean(pickState && !reveal);
  const isStreakActive = streak >= 2;
  const activePowerupType =
    pickState?.mode === 'powerup' ? pickState.powerupType || null : null;
  const activePowerupMeta = activePowerupType
    ? POWERUP_META[activePowerupType] || null
    : null;
  const revealPowerupMeta = reveal?.powerup
    ? POWERUP_META[reveal.powerup] || null
    : null;

  const getTileHighlight = (idx) => {
    if (reveal) {
      if (reveal.shieldBroken && reveal.targetIdx === idx) {
        return 'shield_break';
      }
      if (reveal.affectedIndices && reveal.affectedIndices.includes(idx)) {
        return 'powerup';
      }
      if (reveal.targetIdx === idx) {
        return reveal.powerup ? 'powerup' : 'claimed';
      }
    }
    if (promptBanner && promptBanner.targetIdx === idx) {
      return 'powerup';
    }
    return null;
  };

  const getHeaderSubtitle = () => {
    if (reveal) return reveal.eventText;
    if (activePowerupMeta) return activePowerupMeta.instruction;
    if (pickState) {
      if (pickState.mode === 'steal') {
        return '2x Streak Steal! Tap a rival tile to steal it (or break its shield)!';
      }
      if (isStreakActive) {
        return '2x Streak Active! (No rival tiles yet — tap an empty tile!)';
      }
      return 'Tap any highlighted gray tile to claim it!';
    }
    if (isStreakActive) {
      return '2x Streak Active! Answer right to STEAL a rival tile!';
    }
    if (streak === 1) {
      return '1 more correct in a row = Steal a rival tile!';
    }
    return '2 correct in a row = Steal a rival tile!';
  };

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
        gap: 'clamp(8px, 1.5dvh, 16px)'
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
          padding: 'clamp(10px, 1.5dvh, 16px) clamp(14px, 2vw, 24px)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px'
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
            {getHeaderSubtitle()}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
              borderRadius: 'var(--radius-base)',
              padding: '8px 12px',
              fontSize: 'var(--text-label)',
              fontWeight: 800
            }}
          >
            Tiles: {tileCount}
          </div>

          <div
            style={{
              backgroundColor: isStreakActive ? 'var(--team-orange)' : 'var(--surface)',
              color: isStreakActive ? 'var(--surface)' : 'var(--ink)',
              border: isStreakActive ? '2px solid var(--surface)' : '2px solid transparent',
              borderRadius: 'var(--radius-base)',
              padding: '6px 12px',
              fontSize: 'var(--text-label)',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            {isStreakActive && <Flame size={16} strokeWidth={2.5} />}
            <span>{isStreakActive ? `Streak: ${streak} (Steal!)` : `Streak: ${streak}`}</span>
          </div>

          <div
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
              borderRadius: 'var(--radius-base)',
              padding: '8px 12px',
              fontSize: 'var(--text-label)',
              fontWeight: 800
            }}
          >
            Correct: {correctCount}
          </div>
        </div>
      </header>

      {/* Interactive 6x6 Tile Board Mode: Left Power-Up & Streak Guide + Right Board */}
      {pickState ? (
        <div className="pick-board-layout internal-scroll">
          {/* LEFT PANEL: Mystery Power-Ups & Streak/Shield Rules */}
          <Card
            padding={16}
            style={{
              height: '100%',
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} strokeWidth={2.5} style={{ color: 'var(--team-orange)', flexShrink: 0 }} />
                <p
                  style={{
                    fontSize: 'var(--text-label)',
                    fontWeight: 800,
                    color: 'var(--ink)'
                  }}
                >
                  6 HIDDEN MYSTERY TILES
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {POWERUP_GUIDE_ITEMS.map(({ key, name, desc, color, Icon }) => {
                  const isActivePowerup =
                    activePowerupType === key || reveal?.powerup === key;
                  return (
                    <div
                      key={key}
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderRadius: 'var(--radius-base)',
                        border: isActivePowerup ? `3px solid ${color}` : '2px solid transparent',
                        padding: '8px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px'
                      }}
                    >
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: 'var(--radius-tile)',
                          backgroundColor: color,
                          color: 'var(--surface)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Icon size={18} strokeWidth={2.5} />
                      </div>

                      <div>
                        <p
                          style={{
                            fontSize: 'var(--text-label)',
                            fontWeight: 800,
                            color: 'var(--ink)'
                          }}
                        >
                          {name}
                        </p>
                        <p
                          style={{
                            fontSize: 'var(--text-label)',
                            fontWeight: 600,
                            color: 'var(--ink-soft)'
                          }}
                        >
                          {desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Rules: 2-Streak Steal + 3-in-a-Row Shield Armor */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  backgroundColor: 'var(--bg)',
                  borderRadius: 'var(--radius-base)',
                  border:
                    pickState.mode === 'steal' || isStreakActive
                      ? '3px solid var(--team-orange)'
                      : '2px solid transparent',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: 'var(--radius-tile)',
                    backgroundColor: 'var(--team-orange)',
                    color: 'var(--surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Flame size={18} strokeWidth={2.5} />
                </div>
                <div>
                  <p
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    2 in a Row = Steal!
                  </p>
                  <p
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 600,
                      color: 'var(--ink-soft)'
                    }}
                  >
                    Steals a rival tile—or shatters 1 Shield!
                  </p>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: 'var(--bg)',
                  borderRadius: 'var(--radius-base)',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: 'var(--radius-tile)',
                    backgroundColor: 'var(--team-blue)',
                    color: 'var(--surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Shield size={18} strokeWidth={2.5} />
                </div>
                <div>
                  <p
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    3 in a Row = Shield Armor!
                  </p>
                  <p
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 600,
                      color: 'var(--ink-soft)'
                    }}
                  >
                    Blocks 1 steal/blast per tile (takes 2 hits to take)!
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* RIGHT PANEL: 6x6 Interactive Board + Power-Up Target Picker */}
          <Card
            team={team}
            padding={16}
            style={{
              height: '100%',
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            {/* 1) Completed Move Reveal Banner */}
            {reveal ? (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.2 }}
                style={{
                  width: '100%',
                  backgroundColor: revealPowerupMeta
                    ? revealPowerupMeta.color
                    : reveal.shieldBroken
                    ? 'var(--team-orange)'
                    : teamBg,
                  color: 'var(--surface)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: 'var(--shadow-flat)',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                  {revealPowerupMeta ? (
                    <revealPowerupMeta.Icon size={28} strokeWidth={3} style={{ flexShrink: 0 }} />
                  ) : reveal.shieldBroken ? (
                    <ShieldOff size={28} strokeWidth={3} style={{ flexShrink: 0 }} />
                  ) : (
                    <Sparkles size={24} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                  )}
                  <div>
                    <p
                      style={{
                        fontSize: 'var(--text-label)',
                        fontWeight: 800
                      }}
                    >
                      {reveal.shieldOverload
                        ? 'SHIELD OVERLOAD!'
                        : reveal.shieldBroken
                        ? 'SHIELD BROKEN!'
                        : revealPowerupMeta
                        ? revealPowerupMeta.title
                        : reveal.isSteal
                        ? 'TILE STOLEN!'
                        : 'TILE CLAIMED!'}
                    </p>
                    <p
                      style={{
                        fontSize: 'var(--text-label)',
                        fontWeight: 600
                      }}
                    >
                      {reveal.eventText}
                    </p>
                  </div>
                </div>

                {onDismissReveal && (
                  <Button
                    variant="answer"
                    fullWidth={false}
                    style={{
                      minHeight: '36px',
                      padding: '6px 14px',
                      fontSize: 'var(--text-label)',
                      fontWeight: 800
                    }}
                    onClick={onDismissReveal}
                  >
                    Next Question
                  </Button>
                )}
              </motion.div>
            ) : activePowerupMeta ? (
              /* 2) Active Power-Up Target Selection Banner + Random Tile */
              <motion.div
                key={promptBanner?.id || activePowerupType}
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.2 }}
                style={{
                  width: '100%',
                  backgroundColor: activePowerupMeta.color,
                  color: 'var(--surface)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: 'var(--shadow-flat)',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                  <activePowerupMeta.Icon size={28} strokeWidth={3} style={{ flexShrink: 0 }} />
                  <div>
                    <p
                      style={{
                        fontSize: 'var(--text-label)',
                        fontWeight: 800
                      }}
                    >
                      MYSTERY POWER-UP: {activePowerupMeta.title}
                      {pickState.picksLeft > 1 ? ` (${pickState.picksLeft} Picks Left)` : ''}
                    </p>
                    <p
                      style={{
                        fontSize: 'var(--text-label)',
                        fontWeight: 600
                      }}
                    >
                      {activePowerupMeta.instruction}
                    </p>
                  </div>
                </div>

                <Button
                  variant="answer"
                  fullWidth={false}
                  disabled={submittingTile}
                  style={{
                    minHeight: '38px',
                    padding: '6px 14px',
                    fontSize: 'var(--text-label)',
                    fontWeight: 800
                  }}
                  onClick={() => handleChooseTile(null)}
                >
                  Random Tile
                </Button>
              </motion.div>
            ) : (
              /* 3) Standard Claim / 2-Streak Steal Header */
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {pickState.mode === 'steal' && (
                    <Flame size={22} strokeWidth={2.5} style={{ color: 'var(--team-orange)' }} />
                  )}
                  <p
                    style={{
                      fontSize: 'var(--text-answer-btn)',
                      fontWeight: 800,
                      color: pickState.mode === 'steal' ? 'var(--team-orange)' : 'var(--ink)'
                    }}
                  >
                    {pickState.mode === 'steal'
                      ? '2x Streak Steal! Take a Rival Tile'
                      : isStreakActive
                      ? 'Pick Your Tile (2x Streak Ready)'
                      : 'Pick Your Tile'}
                  </p>
                </div>

                <Button
                  variant="answer"
                  fullWidth={false}
                  disabled={submittingTile}
                  style={{
                    minHeight: '40px',
                    padding: '8px 16px',
                    fontSize: 'var(--text-label)',
                    fontWeight: 800
                  }}
                  onClick={() => handleChooseTile(null)}
                >
                  Random Tile
                </Button>
              </div>
            )}

            {/* 6x6 Grid (Only do-able tiles are highlighted; others are dimmed) */}
            <div className="player-board-box">
              {tiles.map((owner, idx) => {
                const canPick = doableSet.has(idx);
                return (
                  <Tile
                    key={idx}
                    owner={owner}
                    label={idx + 1}
                    shielded={Boolean(shieldedTiles[idx])}
                    selectable={canPick}
                    dimmed={isPickingActive && !canPick}
                    highlight={getTileHighlight(idx)}
                    powerupType={activePowerupType || reveal?.powerup || null}
                    onClick={() => handleChooseTile(idx)}
                  />
                );
              })}
            </div>
          </Card>
        </div>
      ) : (
        <>
          {/* Full Unclipped Question Card + Listen Button */}
          {question ? (
            <Card
              team={team}
              padding={16}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px'
              }}
            >
              <p
                style={{
                  flex: 1,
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

              <Button
                variant="answer"
                fullWidth={false}
                style={{
                  minHeight: '48px',
                  padding: '8px 16px',
                  flexShrink: 0
                }}
                onClick={handleSpeakPrompt}
              >
                <Volume2 size={24} strokeWidth={2.5} />
              </Button>
            </Card>
          ) : (
            <Card
              padding={16}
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

          {/* Responsive Answer Grid (2x2 on laptop/tablet, 1-column on mobile) */}
          {question && (
            <div className="answer-grid">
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
        </>
      )}
    </motion.div>
  );
}