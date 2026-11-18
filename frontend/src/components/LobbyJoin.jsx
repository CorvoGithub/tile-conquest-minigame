import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import TeamBadge from './ui/TeamBadge.jsx';

const HOST_PIN = '604431';
const TEAMS = ['blue', 'orange', 'purple', 'teal'];

const TEAM_LABELS = {
  blue: 'Blue Team',
  orange: 'Orange Team',
  purple: 'Purple Team',
  teal: 'Teal Team'
};

export default function LobbyJoin({
  onJoinRoom,
  onCreateHostRoom,
  joinedPlayer = null,
  onNotify = null
}) {
  const [roomCode, setRoomCode] = useState('');
  const [groupName, setGroupName] = useState('');

  const [showHostPin, setShowHostPin] = useState(false);
  const [hostPin, setHostPin] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanCode = roomCode.trim().toUpperCase();
    const cleanName = groupName.trim();

    if (cleanCode.length !== 4) {
      if (onNotify) onNotify('Enter the 4-letter room code shown on the screen.');
      return;
    }

    if (!cleanName) {
      if (onNotify) onNotify('Enter your group name before joining.');
      return;
    }

    if (onJoinRoom) {
      onJoinRoom({ code: cleanCode, name: cleanName });
    }
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (hostPin.trim() !== HOST_PIN) {
      if (onNotify) onNotify('Incorrect PIN. Enter the 6-digit host PIN.');
      setHostPin('');
      return;
    }

    setPinPinReset();
    if (onCreateHostRoom) {
      onCreateHostRoom();
    }
  };

  const setPinPinReset = () => {
    setHostPin('');
    setShowHostPin(false);
  };

  if (joinedPlayer) {
    const teamKey = joinedPlayer.team || 'blue';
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
        <Card padding={24} style={{ flexShrink: 0 }}>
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
                ROOM {joinedPlayer.roomCode}
              </p>
              <h1
                style={{
                  fontSize: 'var(--text-phone-question)',
                  fontWeight: 800,
                  color: 'var(--ink)'
                }}
              >
                Waiting for Teacher to Start
              </h1>
            </div>

            <TeamBadge team={teamKey} showIcon />
          </div>
        </Card>

        <Card
          team={teamKey}
          padding={32}
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div
            style={{
              maxWidth: '640px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '16px'
            }}
          >
            <h2
              style={{
                fontSize: 'var(--text-host-question)',
                fontWeight: 800,
                color: 'var(--ink)',
                lineHeight: 1.1
              }}
            >
              {joinedPlayer.name}
            </h2>

            <p
              style={{
                fontSize: 'var(--text-answer-btn)',
                fontWeight: 600,
                color: 'var(--ink-soft)'
              }}
            >
              Your group is {TEAM_LABELS[teamKey]}. Discuss answers together on your laptop and watch the main screen for the start signal.
            </p>
          </div>
        </Card>
      </motion.div>
    );
  }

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
      {/* Full-Width Top Title Banner */}
      <Card padding={24} style={{ flexShrink: 0 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '24px'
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
              ENGLISH HOBBIES GROUP GAME
            </p>
            <h1
              style={{
                fontSize: 'var(--text-host-question)',
                fontWeight: 800,
                color: 'var(--ink)',
                lineHeight: 1.05
              }}
            >
              Tile Conquest
            </h1>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <p
              style={{
                fontSize: 'var(--text-label)',
                fontWeight: 800,
                color: 'var(--ink-soft)'
              }}
            >
              4 GROUPS • 36 TILES
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {TEAMS.map((t) => (
                <TeamBadge key={t} team={t} showIcon />
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Full-Height 2-Column Main Area with Baseline-Aligned Bottom Buttons */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          alignItems: 'stretch',
          gap: '16px'
        }}
      >
        {/* Left Panel: Student Group Join */}
        <Card
          team="blue"
          padding={32}
          style={{
            height: '100%',
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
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
              FOR STUDENT GROUPS
            </p>
            <h2
              style={{
                fontSize: 'var(--text-phone-question)',
                fontWeight: 800,
                color: 'var(--ink)'
              }}
            >
              Join a Game Room
            </h2>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label
                htmlFor="room-code-input"
                style={{
                  fontSize: 'var(--text-label)',
                  fontWeight: 800,
                  color: 'var(--ink)'
                }}
              >
                Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                maxLength={4}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="KITE"
                autoComplete="off"
                style={{
                  width: '100%',
                  minHeight: '64px',
                  padding: '16px',
                  borderRadius: 'var(--radius-base)',
                  border: '2px solid var(--tile-empty)',
                  boxShadow: 'var(--shadow-flat)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: 'var(--text-answer-btn)',
                  fontWeight: 800,
                  letterSpacing: '8px',
                  textTransform: 'uppercase'
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label
                htmlFor="group-name-input"
                style={{
                  fontSize: 'var(--text-label)',
                  fontWeight: 800,
                  color: 'var(--ink)'
                }}
              >
                Group Name
              </label>
              <input
                id="group-name-input"
                type="text"
                maxLength={20}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group 1"
                autoComplete="off"
                style={{
                  width: '100%',
                  minHeight: '64px',
                  padding: '16px',
                  borderRadius: 'var(--radius-base)',
                  border: '2px solid var(--tile-empty)',
                  boxShadow: 'var(--shadow-flat)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: 'var(--text-answer-btn)',
                  fontWeight: 600
                }}
              />
            </div>

            <div style={{ marginTop: 'auto' }}>
              <Button type="submit" variant="primary" team="blue">
                Join Room as Group
              </Button>
            </div>
          </form>
        </Card>

        {/* Right Panel: Teacher Host Room & PIN Unlock */}
        {onCreateHostRoom && (
          <Card
            team="teal"
            padding={32}
            style={{
              height: '100%',
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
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
                FOR THE TEACHER
              </p>
              <h2
                style={{
                  fontSize: 'var(--text-phone-question)',
                  fontWeight: 800,
                  color: 'var(--ink)',
                  marginBottom: '16px'
                }}
              >
                {showHostPin ? 'Enter Host PIN' : 'Host a Classroom Room'}
              </h2>
              <p
                style={{
                  fontSize: 'var(--text-label)',
                  fontWeight: 600,
                  color: 'var(--ink-soft)'
                }}
              >
                {showHostPin
                  ? 'Enter the 6-digit teacher PIN to open the classroom board.'
                  : 'Create a live 6x6 tile board on the projector laptop and share the 4-letter room code with up to 4 groups.'}
              </p>
            </div>

            {showHostPin ? (
              <form
                onSubmit={handlePinSubmit}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label
                    htmlFor="host-pin-input"
                    style={{
                      fontSize: 'var(--text-label)',
                      fontWeight: 800,
                      color: 'var(--ink)'
                    }}
                  >
                    6-Digit PIN
                  </label>
                  <input
                    id="host-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={hostPin}
                    onChange={(e) => setHostPin(e.target.value)}
                    placeholder="••••••"
                    autoFocus
                    autoComplete="off"
                    style={{
                      width: '100%',
                      minHeight: '64px',
                      padding: '16px',
                      borderRadius: 'var(--radius-base)',
                      border: '2px solid var(--tile-empty)',
                      boxShadow: 'var(--shadow-flat)',
                      backgroundColor: 'var(--surface)',
                      color: 'var(--ink)',
                      fontSize: 'var(--text-answer-btn)',
                      fontWeight: 800,
                      letterSpacing: '8px'
                    }}
                  />
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', gap: '16px' }}>
                  <Button
                    type="button"
                    variant="answer"
                    onClick={setPinPinReset}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" team="teal">
                    Unlock Host Room
                  </Button>
                </div>
              </form>
            ) : (
              <div style={{ marginTop: 'auto' }}>
                <Button
                  variant="primary"
                  team="teal"
                  onClick={() => {
                    setHostPin('');
                    setShowHostPin(true);
                  }}
                >
                  Host a Room
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>
    </motion.div>
  );
}