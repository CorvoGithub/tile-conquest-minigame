const AUDIO_PATHS = {
  click: '/audio/pop-click.mp3',
  correct: '/audio/answer-correct.mp3',
  wrong: '/audio/answer-wrong.mp3',
  lobbyBg: '/audio/home-and-room-bgmusic-loop.mp3',
  gameBg: '/audio/game-on-bgmusic-loop.mp3',
  sessionEnd: '/audio/game-session-end.mp3'
};

class AudioPlayer {
  constructor() {
    this.muted = false;
    this.lobbyBgAudio = null;
    this.gameBgAudio = null;
    this.clickTemplate = null;
    this.activeBgTrack = null; // 'lobby' | 'game' | null

    if (typeof window !== 'undefined') {
      this.clickTemplate = new Audio(AUDIO_PATHS.click);
      this.clickTemplate.preload = 'auto';

      this.lobbyBgAudio = new Audio(AUDIO_PATHS.lobbyBg);
      this.lobbyBgAudio.loop = true;
      this.lobbyBgAudio.volume = 0.3;
      this.lobbyBgAudio.preload = 'auto';

      this.gameBgAudio = new Audio(AUDIO_PATHS.gameBg);
      this.gameBgAudio.loop = true;
      this.gameBgAudio.volume = 0.35;
      this.gameBgAudio.preload = 'auto';

      const unlockHandler = () => {
        if (!this.muted) {
          if (this.activeBgTrack === 'lobby' && this.lobbyBgAudio && this.lobbyBgAudio.paused) {
            this.lobbyBgAudio.play().catch(() => {});
          } else if (this.activeBgTrack === 'game' && this.gameBgAudio && this.gameBgAudio.paused) {
            this.gameBgAudio.play().catch(() => {});
          }
        }
      };

      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
    }
  }

  playOneShot(src, volume = 0.85) {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio(src);
      audio.volume = volume;
      audio.play().catch(() => {});
    } catch {
      // Ignore playback errors prior to first user interaction
    }
  }

  playClick() {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const node = this.clickTemplate
        ? this.clickTemplate.cloneNode()
        : new Audio(AUDIO_PATHS.click);
      node.volume = 0.85;
      node.play().catch(() => {});
    } catch {
      // Ignore playback errors
    }
  }

  playCorrect() {
    this.playOneShot(AUDIO_PATHS.correct, 0.9);
  }

  playWrong() {
    this.playOneShot(AUDIO_PATHS.wrong, 0.9);
  }

  playSessionEnd() {
    this.playOneShot(AUDIO_PATHS.sessionEnd, 0.95);
  }

  startLobbyMusic() {
    this.activeBgTrack = 'lobby';
    if (this.gameBgAudio) {
      this.gameBgAudio.pause();
      this.gameBgAudio.currentTime = 0;
    }
    if (!this.lobbyBgAudio || this.muted) return;
    if (this.lobbyBgAudio.paused) {
      this.lobbyBgAudio.play().catch(() => {});
    }
  }

  startGameMusic() {
    this.activeBgTrack = 'game';
    if (this.lobbyBgAudio) {
      this.lobbyBgAudio.pause();
      this.lobbyBgAudio.currentTime = 0;
    }
    if (!this.gameBgAudio || this.muted) return;
    this.gameBgAudio.currentTime = 0;
    this.gameBgAudio.play().catch(() => {});
  }

  stopAllBgMusic() {
    this.activeBgTrack = null;
    if (this.lobbyBgAudio) {
      this.lobbyBgAudio.pause();
      this.lobbyBgAudio.currentTime = 0;
    }
    if (this.gameBgAudio) {
      this.gameBgAudio.pause();
      this.gameBgAudio.currentTime = 0;
    }
  }

  setMuted(nextMuted) {
    this.muted = Boolean(nextMuted);

    if (this.muted) {
      if (this.lobbyBgAudio) this.lobbyBgAudio.pause();
      if (this.gameBgAudio) this.gameBgAudio.pause();
    } else if (this.activeBgTrack === 'lobby' && this.lobbyBgAudio) {
      this.lobbyBgAudio.play().catch(() => {});
    } else if (this.activeBgTrack === 'game' && this.gameBgAudio) {
      this.gameBgAudio.play().catch(() => {});
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }
}

export const audioPlayer = new AudioPlayer();