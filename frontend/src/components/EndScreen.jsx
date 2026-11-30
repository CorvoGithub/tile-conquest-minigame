import React from 'react';
import { motion } from 'framer-motion';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import TeamBadge from './ui/TeamBadge.jsx';

const TEAMS = ['blue', 'orange', 'purple', 'teal'];

const TEAM_NAMES = {
  blue: 'Blue Team',
  orange: 'Orange Team',
  purple: 'Purple Team',
  teal: 'Teal Team'
};

export default function EndScreen({
  scores = { blue: 0, orange: 0, purple: 0, teal: 0 },
  playerStats = [],
  isHost = false,
  myTeam = null,
  myGroupName = '',
  myCorrectCount = null,
  onPlayAgain = null
}) {
  const entries =
    playerStats.length > 0
      ? [...playerStats]
          .map((g) => ({
            id: g.id || g.team,
            name: g.name,
            team: g.team,
            tilesCount: scores[g.team] ?? g.tilesCount ?? 0,
            correctCount: g.correctCount ?? 0
          }))
          .sort((a, b) => b.tilesCount - a.tilesCount || b.correctCount - a.correctCount)
      : TEAMS.map((team) => ({
          id: team,
          name: TEAM_NAMES[team],
          team,
          tilesCount: scores[team] ?? 0,
          correctCount: 0
        })).sort((a, b) => b.tilesCount - a.tilesCount);

  const maxTiles = entries.length > 0 ? entries[0].tilesCount : 0;
  const topGroups = entries.filter((item) => item.tilesCount === maxTiles);
  const isTie = topGroups.length > 1;
  const soleWinner = !isTie && topGroups.length === 1 ? topGroups[0] : null;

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
      {/* Winner or Tie Announcement */}
      <Card team={soleWinner ? soleWinner.team : null} padding={16} style={{ flexShrink: 0 }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '8px'
          }}
        >
          <p
            style={{
              fontSize: 'var(--text-label)',
              fontWeight: 800,
              color: 'var(--ink-soft)'
            }}
          >
            TIME IS UP
          </p>

          <h1
            style={{
              fontSize: isHost ? 'var(--text-host-question)' : 'var(--text-phone-question)',
              fontWeight: 800,
              color: 'var(--ink)',
              lineHeight: 1.1
            }}
          >
            {isTie ? 'It is a Tie!' : `${soleWinner.name} Wins!`}
          </h1>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            {topGroups.map((g) => (
              <TeamBadge key={g.id} team={g.team} count={g.tilesCount} />
            ))}
          </div>

          {!isHost && myTeam && myCorrectCount !== null && (
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink)'
              }}
            >
              {myGroupName || TEAM_NAMES[myTeam]} finished with {scores[myTeam] ?? 0} tiles and {myCorrectCount} correct answers.
            </p>
          )}
        </div>
      </Card>

      {/* Scrollable Results Container */}
      <div
        className="internal-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        {/* Final Tile Counts */}
        <Card padding={16}>
          <p
            style={{
              fontSize: 'var(--text-label)',
              fontWeight: 800,
              color: 'var(--ink-soft)',
              marginBottom: '12px'
            }}
          >
            FINAL TILE COUNTS
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
              gap: '12px'
            }}
          >
            {entries.map((g) => (
              <div
                key={g.id}
                style={{
                  backgroundColor: 'var(--bg)',
                  borderRadius: 'var(--radius-base)',
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <TeamBadge team={g.team} />
                  <span
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    {g.name}
                  </span>
                </div>

                <span
                  style={{
                    fontSize: 'var(--text-host-score)',
                    fontWeight: 800,
                    color: 'var(--ink)'
                  }}
                >
                  {g.tilesCount}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Host-only Group Summary */}
        {isHost && playerStats.length > 0 && (
          <Card padding={16}>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '12px'
              }}
            >
              GROUP RESULTS
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {entries.map((g) => (
                <div
                  key={g.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    backgroundColor: 'var(--bg)',
                    borderRadius: 'var(--radius-base)',
                    padding: '12px 16px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span
                      style={{
                        fontSize: 'var(--text-answer-btn)',
                        fontWeight: 800,
                        color: 'var(--ink)'
                      }}
                    >
                      {g.name}
                    </span>
                    <TeamBadge team={g.team} />
                  </div>

                  <span
                    style={{
                      fontSize: 'var(--text-answer-btn)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    {g.tilesCount} tiles ({g.correctCount} correct)
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {isHost && onPlayAgain && (
        <div style={{ flexShrink: 0 }}>
          <Button variant="primary" team="blue" onClick={onPlayAgain}>
            Back to Lobby
          </Button>
        </div>
      )}
    </motion.div>
  );
}