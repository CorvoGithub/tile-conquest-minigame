import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useGameSocket } from './hooks/useGameSocket.js';
import { audioPlayer } from './utils/audioPlayer.js';
import Button from './components/ui/Button.jsx';
import LobbyJoin from './components/LobbyJoin.jsx';
import HostLobby from './components/HostLobby.jsx';
import HostGame from './components/HostGame.jsx';
import PlayerGame from './components/PlayerGame.jsx';
import EndScreen from './components/EndScreen.jsx';

const CORNER_BTN_STYLE = {
  minHeight: '40px',
  padding: '8px 16px',
  fontSize: 'var(--text-label)',
  fontWeight: 800
};

function GameRouter() {
  const navigate = useNavigate();
  const [isMuted, setIsMuted] = useState(false);
  const [notification, setNotification] = useState(null);
  const [ipIndex, setIpIndex] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);

  const {
    role,
    phase,
    roomCode,
    hostIps,
    duration,
    setDuration,
    secondsLeft,
    groups,
    playersByTeam,
    tiles,
    shieldedTiles,
    scores,
    recentClaims,
    lastEvent,
    joinedPlayer,
    correctCount,
    streak,
    currentQuestion,
    answerFeedback,
    pickState,
    dismissPickReveal,
    isReconnecting,
    playerStats,
    errorMessage,
    clearError,
    createRoom,
    joinRoom,
    leaveRoom,
    disbandRoom,
    startGame,
    submitAnswer,
    pickTile,
    endGame,
    resetRoom
  } = useGameSocket();

  const showNotification = useCallback((message) => {
    if (!message) return;
    setNotification({
      id: Date.now() + Math.random(),
      message
    });
  }, []);

  useEffect(() => {
    if (errorMessage) {
      showNotification(errorMessage);
      clearError();
    }
  }, [errorMessage, showNotification, clearError]);

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    if (!confirmExit) return;
    const timer = setTimeout(() => setConfirmExit(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmExit]);

  useEffect(() => {
    if (!confirmDisband) return;
    const timer = setTimeout(() => setConfirmDisband(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmDisband]);

  useEffect(() => {
    if (role === null || phase === 'LOBBY') {
      audioPlayer.startLobbyMusic();
    }
  }, [role, phase]);

  useEffect(() => {
    if (role === 'host') {
      navigate('/host', { replace: true });
    } else if (role === 'player' && joinedPlayer) {
      if (phase === 'PLAYING' || phase === 'GAME_OVER') {
        navigate('/play', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } else {
      navigate('/', { replace: true });
    }
  }, [role, joinedPlayer, phase, navigate]);

  const handleToggleMute = () => {
    const next = audioPlayer.toggleMute();
    setIsMuted(next);
  };

  const handleRefresh = () => {
    setTimeout(() => {
      window.location.reload();
    }, 120);
  };

  const handleExitRoomClick = () => {
    if (!confirmExit) {
      setConfirmExit(true);
      return;
    }
    setConfirmExit(false);
    leaveRoom();
  };

  const handleDisbandRoomClick = () => {
    if (!confirmDisband) {
      setConfirmDisband(true);
      return;
    }
    setConfirmDisband(false);
    disbandRoom();
  };

  const currentHostname = window.location.hostname;
  const isLocalhost = currentHostname === 'localhost' || currentHostname === '127.0.0.1';
  const portSegment = window.location.port ? `:${window.location.port}` : '';
  const selectedIp = hostIps.length > 0 ? hostIps[ipIndex % hostIps.length] : null;
  const joinUrl =
    isLocalhost && selectedIp
      ? `${window.location.protocol}//${selectedIp}${portSegment}`
      : window.location.origin;

  return (
    <main className="app-container">
      {/* Floating Overlay Notification (zIndex: 1000, auto-dismisses after 4s) */}
      {notification && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            top: '16px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            width: 'min(560px, calc(100vw - 32px))',
            backgroundColor: 'var(--surface)',
            border: '2px solid var(--team-orange)',
            borderRadius: 'var(--radius-base)',
            boxShadow: 'var(--shadow-flat)',
            padding: '16px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            color: 'var(--ink)',
            fontSize: 'var(--text-label)',
            fontWeight: 800
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <X size={24} strokeWidth={3} style={{ color: 'var(--team-orange)', flexShrink: 0 }} />
            <span>{notification.message}</span>
          </div>

          <Button
            variant="answer"
            fullWidth={false}
            style={{
              minHeight: '32px',
              padding: '8px 16px',
              fontSize: 'var(--text-label)',
              fontWeight: 800
            }}
            onClick={() => setNotification(null)}
          >
            OK
          </Button>
        </div>
      )}

      {/* Persistent Top-Right Corner Bar */}
      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '8px'
        }}
      >
        {role === 'player' && joinedPlayer && (
          <Button
            variant="primary"
            team="orange"
            fullWidth={false}
            style={CORNER_BTN_STYLE}
            onClick={handleExitRoomClick}
          >
            {confirmExit ? 'Confirm Exit?' : 'Exit Room'}
          </Button>
        )}

        {role === 'host' && (
          <Button
            variant="primary"
            team="orange"
            fullWidth={false}
            style={CORNER_BTN_STYLE}
            onClick={handleDisbandRoomClick}
          >
            {confirmDisband ? 'Confirm Disband?' : 'Disband Room'}
          </Button>
        )}

        <Button
          variant="answer"
          fullWidth={false}
          style={CORNER_BTN_STYLE}
          onClick={handleToggleMute}
        >
          {isMuted ? 'Sound: Off' : 'Sound: On'}
        </Button>

        <Button
          variant="answer"
          fullWidth={false}
          style={CORNER_BTN_STYLE}
          onClick={handleRefresh}
        >
          Refresh
        </Button>
      </div>

      {/* Main Screen Content */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <Routes>
          <Route
            path="/"
            element={
              <LobbyJoin
                onJoinRoom={joinRoom}
                onCreateHostRoom={() => createRoom(duration)}
                joinedPlayer={joinedPlayer}
                onNotify={showNotification}
              />
            }
          />

          <Route
            path="/host"
            element={
              role !== 'host' ? (
                <Navigate to="/" replace />
              ) : phase === 'LOBBY' ? (
                <HostLobby
                  roomCode={roomCode}
                  joinUrl={joinUrl}
                  canCycleIp={isLocalhost && hostIps.length > 1}
                  onCycleIp={() => setIpIndex((prev) => prev + 1)}
                  duration={duration}
                  onChangeDuration={setDuration}
                  playersByTeam={playersByTeam}
                  onStartGame={() => startGame(duration)}
                />
              ) : phase === 'PLAYING' ? (
                <HostGame
                  roomCode={roomCode}
                  tiles={tiles}
                  shieldedTiles={shieldedTiles}
                  scores={scores}
                  groups={groups}
                  secondsLeft={secondsLeft}
                  recentClaims={recentClaims}
                  lastEvent={lastEvent}
                  onEndGame={endGame}
                />
              ) : (
                <EndScreen
                  scores={scores}
                  playerStats={playerStats}
                  isHost
                  onPlayAgain={resetRoom}
                />
              )
            }
          />

          <Route
            path="/play"
            element={
              role !== 'player' || !joinedPlayer ? (
                <Navigate to="/" replace />
              ) : phase === 'PLAYING' ? (
                <PlayerGame
                  team={joinedPlayer.team}
                  playerName={joinedPlayer.name}
                  tileCount={scores[joinedPlayer.team] ?? 0}
                  correctCount={correctCount}
                  streak={streak}
                  tiles={tiles}
                  shieldedTiles={shieldedTiles}
                  question={currentQuestion}
                  answerFeedback={answerFeedback}
                  pickState={pickState}
                  isReconnecting={isReconnecting}
                  isMuted={isMuted}
                  onSubmitAnswer={submitAnswer}
                  onPickTile={pickTile}
                  onDismissReveal={dismissPickReveal}
                />
              ) : phase === 'GAME_OVER' ? (
                <EndScreen
                  scores={scores}
                  playerStats={playerStats}
                  isHost={false}
                  myTeam={joinedPlayer.team}
                  myGroupName={joinedPlayer.name}
                  myCorrectCount={correctCount}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <GameRouter />
    </BrowserRouter>
  );
}