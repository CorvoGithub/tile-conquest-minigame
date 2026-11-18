# Tile Conquest (`hobby-fall-arena`)

Real-time multiplayer classroom quiz game for **3rd & 4th grade elementary school students** learning **English Hobbies** vocabulary. Up to **4 student groups** (sharing 1 laptop per group) compete on a live **6x6 (36-tile) board** projected on the teacher's laptop over a local Wi-Fi hotspot—**zero internet required during class**.

<!--START BACKEND-->
cd backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

<!--START FRONTEND-->
cd frontend
npm run dev -- --host

---

## Project Structure

```text
hobby-fall-arena/
├── backend/
│   ├── main.py              # FastAPI WebSocket server + automatic hotspot IP detection
│   ├── game_logic.py        # Room state, 6x6 tile claiming/stealing, Fisher-Yates shuffle
│   ├── questions.py         # 60 Grade 3–4 English Hobbies questions (12 per category)
│   ├── test_sim.py          # Automated 4-group WebSocket simulation test
│   ├── PROTOCOL.md          # WebSocket JSON protocol specification
│   └── requirements.txt
└── frontend/
    ├── public/
    │   └── audio/           # Sound effects & background music (.mp3)
    ├── src/
    │   ├── components/
    │   │   ├── ui/          # Button, Card, Tile, TeamBadge, Timer
    │   │   ├── LobbyJoin.jsx
    │   │   ├── HostLobby.jsx
    │   │   ├── HostGame.jsx
    │   │   ├── PlayerGame.jsx
    │   │   └── EndScreen.jsx
    │   ├── hooks/
    │   │   └── useGameSocket.js
    │   ├── styles/
    │   │   └── theme.css
    │   ├── utils/
    │   │   └── audioPlayer.js
    │   └── App.jsx
    └── package.json