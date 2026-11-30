import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Zap, Bomb, Repeat, ShieldOff } from 'lucide-react';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import Tile from './ui/Tile.jsx';
import TeamBadge from './ui/TeamBadge.jsx';
import Timer from './ui/Timer.jsx';

const TEAMS = ['blue', 'orange', 'purple', 'teal'];

const TEAM_COLOR_VAR = {
  blue: 'var(--team-blue)',
  orange: 'var(--team-orange)',
  purple: 'var(--team-purple)',
  teal: 'var(--team-teal)'
};

const HOST_POWERUP_BADGES = {
  double: { label: 'DOUBLE TILE!', color: 'var(--team-teal)', Icon: Zap },
  blast: { label: 'TILE BLAST!', color: 'var(--team-orange)', Icon: Bomb },
  swap: { label: 'LEADER SWAP!', color: 'var(--team-purple)', Icon: Repeat },
  overload: { label: 'SHIELD OVERLOAD!', color: 'var(--team-orange)', Icon: ShieldOff }
};

export default function HostGame({
  roomCode = 'KITE',
  tiles = Array(36).fill(null),
  shieldedTiles = Array(36).fill(false),
  scores = { blue: 0, orange: 0, purple: 0, teal: 0 },
  groups = [],
  secondsLeft = 300,
  recentClaims = [],
  lastEvent = null,
  onEndGame = null
}) {
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (!confirmEnd) return;
    const timer = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmEnd]);

  const handleEndClick = () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    setConfirmEnd(false);
    if (onEndGame) {
      onEndGame();
    }
  };

  const activeEntries =
    groups.length > 0
      ? groups.map((g) => ({
          team: g.team,
          groupName: g.name,
          score: scores[g.team] ?? 0
        }))
      : TEAMS.map((team) => ({
          team,
          groupName: '',
          score: scores[team] ?? 0
        }));

  const activePowerup =
    lastEvent?.powerup && HOST_POWERUP_BADGES[lastEvent.powerup]
      ? HOST_POWERUP_BADGES[lastEvent.powerup]
      : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      style={{
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '16px'
      }}
    >
      {/* Top Status Bar */}
      <Card padding={16} style={{ flexShrink: 0 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)'
              }}
            >
              ROOM
            </span>
            <span
              className="room-code-text"
              style={{
                fontSize: 'var(--text-host-score)',
                fontWeight: 800,
                color: 'var(--ink)'
              }}
            >
              {roomCode}
            </span>
          </div>

          <Timer secondsLeft={secondsLeft} />

          {onEndGame && (
            <Button
              variant="primary"
              team="orange"
              fullWidth={false}
              onClick={handleEndClick}
            >
              {confirmEnd ? 'Confirm End?' : 'End Game'}
            </Button>
          )}
        </div>
      </Card>

      {/* Main 6x6 Board + Group Scoreboard & Claims */}
      <div className="host-game-grid internal-scroll">
        {/* 6x6 Shared Tile Grid */}
        <Card
          padding={16}
          style={{
            height: '100%',
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div className="host-board-box">
            {tiles.map((owner, idx) => (
              <Tile
                key={idx}
                owner={owner}
                label={idx + 1}
                shielded={Boolean(shieldedTiles[idx])}
              />
            ))}
          </div>
        </Card>

        {/* Right / Bottom Side: Group Scoreboard + Recent Events */}
        <div
          style={{
            height: '100%',
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          {activePowerup && (
            <motion.div
              key={lastEvent.id}
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.2 }}
              style={{
                backgroundColor: activePowerup.color,
                color: 'var(--surface)',
                borderRadius: 'var(--radius-base)',
                boxShadow: 'var(--shadow-flat)',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                flexShrink: 0
              }}
            >
              <activePowerup.Icon size={24} strokeWidth={3} style={{ flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: 'var(--text-label)', fontWeight: 800 }}>
                  {activePowerup.label}
                </p>
                <p style={{ fontSize: 'var(--text-label)', fontWeight: 600 }}>
                  {lastEvent.text}
                </p>
              </div>
            </motion.div>
          )}

          <Card padding={16} style={{ flexShrink: 0 }}>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '12px'
              }}
            >
              TILES PER GROUP (3 IN A ROW = SHIELD)
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {activeEntries.map((entry) => (
                <div
                  key={entry.team}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    backgroundColor: 'var(--bg)',
                    borderRadius: 'var(--radius-base)',
                    padding: '8px 16px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <TeamBadge team={entry.team} />
                    {entry.groupName && (
                      <span
                        style={{
                          fontSize: 'var(--text-label)',
                          fontWeight: 800,
                          color: 'var(--ink)'
                        }}
                      >
                        {entry.groupName}
                      </span>
                    )}
                  </div>

                  <span
                    style={{
                      fontSize: 'var(--text-host-score)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    {entry.score}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card
            padding={16}
            style={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '8px',
                flexShrink: 0
              }}
            >
              RECENT EVENTS
            </p>

            {recentClaims.length === 0 ? (
              <p
                style={{
                  fontSize: 'var(--text-label)',
                  fontWeight: 600,
                  color: 'var(--ink-soft)'
                }}
              >
                No tiles claimed yet.
              </p>
            ) : (
              <ul
                className="internal-scroll"
                style={{
                  flex: 1,
                  minHeight: 0,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                {recentClaims.slice(0, 6).map((claim) => (
                  <li
                    key={claim.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontSize: 'var(--text-label)',
                      fontWeight: 600,
                      color: 'var(--ink-soft)',
                      padding: '8px 0'
                    }}
                  >
                    <span
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: 'var(--radius-tile)',
                        backgroundColor: TEAM_COLOR_VAR[claim.team] || 'var(--tile-empty)',
                        flexShrink: 0
                      }}
                    />
                    <span>{claim.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </motion.div>
  );
}