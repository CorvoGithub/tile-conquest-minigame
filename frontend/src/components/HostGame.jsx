import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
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

export default function HostGame({
  roomCode = 'KITE',
  tiles = Array(36).fill(null),
  scores = { blue: 0, orange: 0, purple: 0, teal: 0 },
  groups = [],
  secondsLeft = 300,
  recentClaims = [],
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
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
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
              style={{
                fontSize: 'var(--text-host-score)',
                fontWeight: 800,
                color: 'var(--ink)',
                letterSpacing: '8px'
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
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.2fr) minmax(300px, 0.8fr)',
          gap: '16px'
        }}
      >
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
          <div
            style={{
              width: 'min(100%, calc(100dvh - 224px))',
              aspectRatio: '1 / 1',
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gridTemplateRows: 'repeat(6, 1fr)',
              gap: '8px'
            }}
          >
            {tiles.map((owner, idx) => (
              <Tile key={idx} owner={owner} label={idx + 1} />
            ))}
          </div>
        </Card>

        {/* Right Side: Group Scoreboard + Recent Claims */}
        <div
          style={{
            height: '100%',
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          <Card padding={16} style={{ flexShrink: 0 }}>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '16px'
              }}
            >
              TILES PER GROUP
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {activeEntries.map((entry) => (
                <div
                  key={entry.team}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '16px',
                    backgroundColor: 'var(--bg)',
                    borderRadius: 'var(--radius-base)',
                    padding: '8px 16px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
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
              RECENT CLAIMS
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
                {recentClaims.slice(0, 5).map((claim) => (
                  <li
                    key={claim.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '16px',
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