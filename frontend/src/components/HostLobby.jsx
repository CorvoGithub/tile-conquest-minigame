import React from 'react';
import { motion } from 'framer-motion';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import TeamBadge from './ui/TeamBadge.jsx';

const TEAMS = ['blue', 'orange', 'purple', 'teal'];
const DURATION_OPTIONS = [
  { label: '3 min', seconds: 180 },
  { label: '5 min', seconds: 300 },
  { label: '7 min', seconds: 420 }
];

export default function HostLobby({
  roomCode = 'KITE',
  joinUrl = 'http://192.168.137.1:5173',
  canCycleIp = false,
  onCycleIp = null,
  duration = 300,
  onChangeDuration,
  playersByTeam = { blue: [], orange: [], purple: [], teal: [] },
  onStartGame
}) {
  const totalGroups = TEAMS.reduce(
    (sum, team) => sum + (playersByTeam[team]?.length || 0),
    0
  );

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
      {/* Room Code & Network Join URL Card */}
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
          <div>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '8px'
              }}
            >
              ROOM CODE
            </p>
            <div
              className="room-code-text"
              style={{
                fontSize: 'var(--text-host-question)',
                fontWeight: 800,
                color: 'var(--ink)',
                lineHeight: 1.05
              }}
            >
              {roomCode}
            </div>
          </div>

          <div>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)',
                marginBottom: '8px'
              }}
            >
              OPEN ON EACH GROUP DEVICE
            </p>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <span
                style={{
                  fontSize: 'var(--text-host-score)',
                  fontWeight: 800,
                  color: 'var(--team-blue)',
                  wordBreak: 'break-all'
                }}
              >
                {joinUrl}
              </span>

              {canCycleIp && onCycleIp && (
                <Button
                  variant="answer"
                  fullWidth={false}
                  style={{
                    minHeight: '40px',
                    padding: '8px 16px',
                    fontSize: 'var(--text-label)',
                    fontWeight: 800
                  }}
                  onClick={onCycleIp}
                >
                  Switch IP
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Duration Selector */}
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
          <div>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink)'
              }}
            >
              Game Duration
            </p>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 600,
                color: 'var(--ink-soft)'
              }}
            >
              Groups joined: {totalGroups} / 4
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {DURATION_OPTIONS.map((opt) => (
              <Button
                key={opt.seconds}
                variant={duration === opt.seconds ? 'primary' : 'answer'}
                team="blue"
                fullWidth={false}
                onClick={() => onChangeDuration && onChangeDuration(opt.seconds)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* 4 Group Color Slots */}
      <div
        className="internal-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          gap: '16px',
          alignContent: 'start'
        }}
      >
        {TEAMS.map((team) => {
          const assignedGroup = (playersByTeam[team] || [])[0] || null;
          return (
            <Card key={team} team={team} padding={16}>
              <div style={{ marginBottom: '12px' }}>
                <TeamBadge team={team} showIcon />
              </div>

              {!assignedGroup ? (
                <p
                  style={{
                    fontSize: 'var(--text-label)',
                    fontWeight: 600,
                    color: 'var(--ink-soft)'
                  }}
                >
                  Waiting for group...
                </p>
              ) : (
                <div
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderRadius: 'var(--radius-base)',
                    padding: '12px 16px',
                    fontSize: 'var(--text-answer-btn)',
                    fontWeight: 800,
                    color: 'var(--ink)',
                    wordBreak: 'break-word'
                  }}
                >
                  {assignedGroup.name}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Start Game Action */}
      <div style={{ flexShrink: 0 }}>
        <Button
          variant="primary"
          team="teal"
          disabled={totalGroups === 0}
          onClick={onStartGame}
        >
          Start Game
        </Button>
      </div>
    </motion.div>
  );
}