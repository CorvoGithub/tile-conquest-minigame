# Tile Conquest WebSocket Protocol (Group Laptop Edition)

Endpoint: `ws://<host>:8000/ws`

All messages are UTF-8 JSON objects containing a `"type"` field. Each connected player client represents one student group sharing a laptop (maximum 4 groups per room, assigned 1-to-1 to `blue`, `orange`, `purple`, `teal`).

---

## 1. Client -> Server Messages

### `create_room`
Sent by the Host screen to create a new room.
```json
{
  "type": "create_room",
  "duration": 300
}