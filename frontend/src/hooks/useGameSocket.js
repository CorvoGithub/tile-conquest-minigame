import { useState, useRef, useCallback, useEffect } from 'react';
import { audioPlayer } from '../utils/audioPlayer.js';

const EMPTY_TEAMS = { blue: [], orange: [], purple: [], teal: [] };
const EMPTY_SCORES = { blue: 0, orange: 0, purple: 0, teal: 0 };

export function useGameSocket() {
  const [role, setRole] = useState(null); // 'host' | 'player' | null
  const [phase, setPhase] = useState('LOBBY'); // 'LOBBY' | 'PLAYING' | 'GAME_OVER'
  const [roomCode, setRoomCode] = useState('');
  const [hostIps, setHostIps] = useState([]);
  const [duration, setDuration] = useState(300);
  const [secondsLeft, setSecondsLeft] = useState(300);

  const [groups, setGroups] = useState([]);
  const [playersByTeam, setPlayersByTeam] = useState(EMPTY_TEAMS);
  const [tiles, setTiles] = useState(() => Array(36).fill(null));
  const [shieldedTiles, setShieldedTiles] = useState(() => Array(36).fill(false));
  const [scores, setScores] = useState(EMPTY_SCORES);
  const [recentClaims, setRecentClaims] = useState([]);
  const [lastEvent, setLastEvent] = useState(null);

  const [joinedPlayer, setJoinedPlayer] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [pickState, setPickState] = useState(null);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const [winner, setWinner] = useState(null);
  const [playerStats, setPlayerStats] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  const wsRef = useRef(null);
  const sessionRef = useRef(null);
  const intentionalCloseRef = useRef(false);
  const reconnectTimerRef = useRef(null);

  const pendingOptionIdxRef = useRef(null);
  const feedbackActiveRef = useRef(false);
  const feedbackTimerRef = useRef(null);
  const pickActiveRef = useRef(false);
  const revealTimerRef = useRef(null);
  const queuedQuestionRef = useRef(null);
  const queuedPickRef = useRef(null);

  const clearError = useCallback(() => {
    setErrorMessage('');
  }, []);

  const dismissPickReveal = useCallback(() => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    pickActiveRef.current = false;
    queuedPickRef.current = null;
    setPickState(null);

    if (queuedQuestionRef.current) {
      setCurrentQuestion(queuedQuestionRef.current);
      queuedQuestionRef.current = null;
    }
  }, []);

  const clearFeedbackTimers = useCallback(() => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    feedbackActiveRef.current = false;
    pickActiveRef.current = false;
    queuedQuestionRef.current = null;
    queuedPickRef.current = null;
    pendingOptionIdxRef.current = null;
    setAnswerFeedback(null);
    setPickState(null);
  }, []);

  const resetLocalSessionState = useCallback(
    (noticeMessage = '') => {
      sessionRef.current = null;
      setIsReconnecting(false);
      audioPlayer.startLobbyMusic();
      clearFeedbackTimers();
      setRole(null);
      setPhase('LOBBY');
      setRoomCode('');
      setHostIps([]);
      setJoinedPlayer(null);
      setGroups([]);
      setPlayersByTeam(EMPTY_TEAMS);
      setTiles(Array(36).fill(null));
      setShieldedTiles(Array(36).fill(false));
      setScores(EMPTY_SCORES);
      setRecentClaims([]);
      setLastEvent(null);
      setCorrectCount(0);
      setStreak(0);
      setCurrentQuestion(null);
      setWinner(null);
      setPlayerStats([]);
      setErrorMessage(noticeMessage);
    },
    [clearFeedbackTimers]
  );

  const closeSocketCleanly = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      intentionalCloseRef.current = true;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const openSocketWithPayload = useCallback(
    (initialPayload) => {
      closeSocketCleanly();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.hostname}:8000/ws`;

      intentionalCloseRef.current = false;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setErrorMessage('');
        setIsReconnecting(false);
        ws.send(JSON.stringify(initialPayload));
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        switch (msg.type) {
          case 'room_created': {
            audioPlayer.startLobbyMusic();
            setRole('host');
            setPhase('LOBBY');
            setRoomCode(msg.code);
            if (Array.isArray(msg.host_ips)) {
              setHostIps(msg.host_ips);
            }
            setDuration(msg.duration || 300);
            setSecondsLeft(msg.duration || 300);
            setErrorMessage('');
            if (sessionRef.current) {
              sessionRef.current.code = msg.code;
            }
            break;
          }

          case 'joined': {
            const nextPhase = msg.phase || 'LOBBY';
            setIsReconnecting(false);
            setRole('player');
            setRoomCode(msg.code);
            setPhase(nextPhase);
            setCorrectCount(msg.correct_count ?? 0);
            setStreak(msg.streak ?? 0);
            setJoinedPlayer({
              roomCode: msg.code,
              name: msg.name,
              team: msg.team,
              playerId: msg.player_id
            });
            setErrorMessage('');

            if (nextPhase === 'PLAYING' && msg.pending_pick) {
              pickActiveRef.current = true;
              setPickState({
                mode: msg.pick_mode || 'claim',
                powerupType: msg.powerup_type || null,
                picksLeft: msg.picks_left || 0,
                validTargets: Array.isArray(msg.valid_targets) ? msg.valid_targets : [],
                promptBanner: null,
                reveal: null
              });
            } else {
              pickActiveRef.current = false;
              setPickState(null);
            }

            if (nextPhase === 'PLAYING') {
              audioPlayer.startGameMusic();
            } else if (nextPhase === 'LOBBY') {
              audioPlayer.startLobbyMusic();
            } else {
              audioPlayer.stopAllBgMusic();
            }
            break;
          }

          case 'left_room': {
            resetLocalSessionState('');
            closeSocketCleanly();
            break;
          }

          case 'room_disbanded': {
            const notice =
              role === 'host'
                ? ''
                : msg.message || 'The host disbanded the room.';
            resetLocalSessionState(notice);
            closeSocketCleanly();
            break;
          }

          case 'lobby_update': {
            audioPlayer.startLobbyMusic();
            setRoomCode(msg.code);
            if (typeof msg.duration === 'number') {
              setDuration(msg.duration);
              setSecondsLeft(msg.duration);
            }
            setGroups(msg.groups || []);
            setPlayersByTeam(msg.players_by_team || EMPTY_TEAMS);
            setTiles(Array(36).fill(null));
            setShieldedTiles(Array(36).fill(false));
            setScores(EMPTY_SCORES);
            setRecentClaims([]);
            setLastEvent(null);
            setWinner(null);
            setPlayerStats([]);
            clearFeedbackTimers();
            setCurrentQuestion(null);
            setPhase('LOBBY');
            break;
          }

          case 'game_started': {
            clearFeedbackTimers();
            setPhase('PLAYING');
            setDuration(msg.duration || 300);
            setSecondsLeft(msg.duration || 300);
            setTiles(msg.tiles || Array(36).fill(null));
            setShieldedTiles(msg.shielded_tiles || Array(36).fill(false));
            setScores(msg.scores || EMPTY_SCORES);
            if (Array.isArray(msg.groups)) {
              setGroups(msg.groups);
            }
            setRecentClaims(msg.recent_claims || []);
            setLastEvent(null);
            setWinner(null);
            setPlayerStats([]);
            setCorrectCount(0);
            setStreak(0);
            audioPlayer.startGameMusic();
            break;
          }

          case 'question': {
            const nextQ = {
              id: msg.id,
              prompt: msg.prompt,
              options: msg.options
            };
            if (feedbackActiveRef.current || pickActiveRef.current) {
              queuedQuestionRef.current = nextQ;
            } else {
              setCurrentQuestion(nextQ);
            }
            break;
          }

          case 'answer_result': {
            const selectedIdx = pendingOptionIdxRef.current;
            const isCorrect = Boolean(msg.correct);
            setCorrectCount(msg.correct_count ?? 0);
            setStreak(msg.streak ?? 0);

            if (Array.isArray(msg.tiles)) {
              setTiles(msg.tiles);
            }
            if (Array.isArray(msg.shielded_tiles)) {
              setShieldedTiles(msg.shielded_tiles);
            }

            if (isCorrect) {
              audioPlayer.playCorrect();
            } else {
              audioPlayer.playWrong();
            }

            if (feedbackTimerRef.current) {
              clearTimeout(feedbackTimerRef.current);
            }

            if (isCorrect && msg.pending_pick) {
              pickActiveRef.current = true;
              queuedPickRef.current = {
                mode: msg.pick_mode || 'claim',
                powerupType: null,
                picksLeft: 0,
                validTargets: Array.isArray(msg.valid_targets) ? msg.valid_targets : [],
                promptBanner: null,
                reveal: null
              };
            } else {
              pickActiveRef.current = false;
              queuedPickRef.current = null;
            }

            feedbackActiveRef.current = true;
            setAnswerFeedback({
              selectedIndex: selectedIdx,
              correct: isCorrect
            });

            const delayMs = isCorrect ? 650 : 1700;
            feedbackTimerRef.current = setTimeout(() => {
              feedbackActiveRef.current = false;
              feedbackTimerRef.current = null;
              pendingOptionIdxRef.current = null;
              setAnswerFeedback(null);

              if (queuedPickRef.current) {
                setPickState(queuedPickRef.current);
                queuedPickRef.current = null;
              } else if (queuedQuestionRef.current) {
                setCurrentQuestion(queuedQuestionRef.current);
                queuedQuestionRef.current = null;
              }
            }, delayMs);
            break;
          }

          case 'tile_picked': {
            if (Array.isArray(msg.tiles)) {
              setTiles(msg.tiles);
            }
            if (Array.isArray(msg.shielded_tiles)) {
              setShieldedTiles(msg.shielded_tiles);
            }

            if (revealTimerRef.current) {
              clearTimeout(revealTimerRef.current);
              revealTimerRef.current = null;
            }

            // Player found a Mystery Power-Up (or has 1 more Tile Blast pick remaining)!
            if (msg.needs_more_picks) {
              pickActiveRef.current = true;
              queuedPickRef.current = null;
              setPickState({
                mode: 'powerup',
                powerupType: msg.powerup_type || msg.powerup || 'double',
                picksLeft: msg.picks_left || 1,
                validTargets: Array.isArray(msg.valid_targets) ? msg.valid_targets : [],
                promptBanner: {
                  id: Date.now() + Math.random(),
                  eventText: msg.event_text || 'Mystery Power-Up!',
                  powerup: msg.powerup_type || msg.powerup || 'double',
                  targetIdx: typeof msg.target_idx === 'number' ? msg.target_idx : null
                },
                reveal: null
              });
              break;
            }

            // Turn's tile picks are complete -> show final confirmation, then next question
            const revealInfo = {
              id: Date.now() + Math.random(),
              eventText: msg.event_text || 'Tile claimed!',
              targetIdx: typeof msg.target_idx === 'number' ? msg.target_idx : null,
              isSteal: Boolean(msg.is_steal),
              shieldBroken: Boolean(msg.shield_broken),
              shieldOverload: Boolean(msg.shield_overload),
              powerup: msg.powerup || null,
              affectedIndices: Array.isArray(msg.affected_indices) ? msg.affected_indices : []
            };

            pickActiveRef.current = true;
            queuedPickRef.current = null;
            setPickState((prev) => ({
              mode: prev?.mode || 'claim',
              powerupType: null,
              picksLeft: 0,
              validTargets: [],
              promptBanner: null,
              reveal: revealInfo
            }));

            const revealDurationMs =
              revealInfo.powerup || revealInfo.shieldBroken || revealInfo.shieldOverload
                ? 3500
                : 2500;
            revealTimerRef.current = setTimeout(() => {
              dismissPickReveal();
            }, revealDurationMs);
            break;
          }

          case 'grid_update': {
            if (Array.isArray(msg.tiles)) {
              setTiles(msg.tiles);
            }
            if (Array.isArray(msg.shielded_tiles)) {
              setShieldedTiles(msg.shielded_tiles);
            }
            if (msg.scores) {
              setScores(msg.scores);
            }
            if (Array.isArray(msg.recent_claims)) {
              setRecentClaims(msg.recent_claims);
            }
            if (msg.last_event !== undefined) {
              setLastEvent(msg.last_event);
            }
            break;
          }

          case 'timer': {
            if (typeof msg.seconds_left === 'number') {
              setSecondsLeft(msg.seconds_left);
            }
            break;
          }

          case 'game_over': {
            clearFeedbackTimers();
            audioPlayer.stopAllBgMusic();
            audioPlayer.playSessionEnd();
            setPhase('GAME_OVER');
            if (msg.scores) {
              setScores(msg.scores);
            }
            setWinner(msg.winner || null);
            setPlayerStats(msg.player_stats || []);
            break;
          }

          case 'error': {
            setErrorMessage(msg.message || 'Unable to connect to room.');
            if (!joinedPlayer && role !== 'host') {
              sessionRef.current = null;
            }
            break;
          }

          default:
            break;
        }
      };

      ws.onerror = () => {
        setErrorMessage('Cannot reach game server. Check your hotspot connection.');
      };

      ws.onclose = () => {
        if (intentionalCloseRef.current) {
          return;
        }
        const saved = sessionRef.current;
        if (saved && saved.role === 'player' && saved.code && saved.name) {
          setIsReconnecting(true);
          reconnectTimerRef.current = setTimeout(() => {
            openSocketWithPayload({
              type: 'join_room',
              code: saved.code,
              name: saved.name
            });
          }, 1000);
        } else if (saved && saved.role === 'host') {
          audioPlayer.stopAllBgMusic();
          setErrorMessage('Host connection lost. Refresh or disband to create a new room.');
        }
      };
    },
    [clearFeedbackTimers, closeSocketCleanly, dismissPickReveal, joinedPlayer, resetLocalSessionState, role]
  );

  const createRoom = useCallback(
    (initialDuration = 300) => {
      sessionRef.current = { role: 'host', code: '', name: '' };
      setDuration(initialDuration);
      openSocketWithPayload({
        type: 'create_room',
        duration: initialDuration
      });
    },
    [openSocketWithPayload]
  );

  const joinRoom = useCallback(
    ({ code, name }) => {
      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();
      sessionRef.current = { role: 'player', code: cleanCode, name: cleanName };
      openSocketWithPayload({
        type: 'join_room',
        code: cleanCode,
        name: cleanName
      });
    },
    [openSocketWithPayload]
  );

  const leaveRoom = useCallback(() => {
    sessionRef.current = null;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'leave_room' }));
    }
    resetLocalSessionState('');
    setTimeout(() => closeSocketCleanly(), 150);
  }, [closeSocketCleanly, resetLocalSessionState]);

  const disbandRoom = useCallback(() => {
    sessionRef.current = null;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'disband_room' }));
    }
    resetLocalSessionState('');
    setTimeout(() => closeSocketCleanly(), 150);
  }, [closeSocketCleanly, resetLocalSessionState]);

  const startGame = useCallback(
    (chosenDuration) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'start_game',
            duration: chosenDuration ?? duration
          })
        );
      }
    },
    [duration]
  );

  const submitAnswer = useCallback(({ questionId, optionIndex }) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      pendingOptionIdxRef.current = optionIndex;
      wsRef.current.send(
        JSON.stringify({
          type: 'submit_answer',
          question_id: questionId,
          option_index: optionIndex
        })
      );
    }
  }, []);

  const pickTile = useCallback((tileIndex = null) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'pick_tile',
          tile_index: tileIndex
        })
      );
    }
  }, []);

  const endGame = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'end_game' }));
    }
  }, []);

  const resetRoom = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reset_room' }));
    }
  }, []);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      audioPlayer.stopAllBgMusic();
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
      if (revealTimerRef.current) {
        clearTimeout(revealTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return {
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
    winner,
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
  };
}