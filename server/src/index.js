/* Карточная академия — игровой сервер.
   HTTP: health-check (нужен хостингу). WS: комнаты «дурак с другом». */
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { DurakGame } from './durak.js';
import { handleAI } from './ai.js';
import { handleEntitlement } from './entitlement.js';

const PORT = process.env.PORT || 8787;

/* ─── комнаты ─── */
const rooms = new Map(); // code -> {sockets:[ws|null, ws|null], game, again:[bool,bool]}
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() {
  for (let tries = 0; tries < 50; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_ALPHABET[(Math.random() * CODE_ALPHABET.length) | 0];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function broadcastState(room) {
  for (const seat of [0, 1]) send(room.sockets[seat], { t: 'state', view: room.game.view(seat) });
}
function leaveRoom(ws) {
  const code = ws._room;
  if (!code) return;
  const room = rooms.get(code);
  ws._room = null;
  if (!room) return;
  const peer = room.sockets[ws._seat === 0 ? 1 : 0];
  send(peer, { t: 'left' });
  if (peer) peer._room = null;
  rooms.delete(code);
}

/* ─── сервер ─── */
const server = http.createServer((req, res) => {
  const origin = req.headers.origin || '';
  const okOrigin = origin === 'https://u-specter.github.io' || origin.startsWith('http://localhost');
  const cors = {
    'Access-Control-Allow-Origin': okOrigin ? origin : 'https://u-specter.github.io',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (req.url === '/ai' && req.method === 'POST') { handleAI(req, res, cors); return; }
  if (req.url === '/entitlement' && req.method === 'POST') { handleEntitlement(req, res, cors); return; }
  res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
  res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
});
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws._alive = true;
  ws.on('pong', () => { ws._alive = true; });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    const room = ws._room ? rooms.get(ws._room) : null;

    switch (m.t) {
      case 'create': {
        leaveRoom(ws);
        const code = newCode();
        if (!code) return send(ws, { t: 'err', msg: 'Сервер переполнен, попробуй позже' });
        rooms.set(code, { sockets: [ws, null], game: null, again: [false, false] });
        ws._room = code; ws._seat = 0;
        send(ws, { t: 'room', code });
        break;
      }
      case 'join': {
        leaveRoom(ws);
        const code = String(m.code || '').trim().toUpperCase();
        const r = rooms.get(code);
        if (!r) return send(ws, { t: 'err', msg: 'Комната не найдена — проверь код' });
        if (r.sockets[1]) return send(ws, { t: 'err', msg: 'В комнате уже двое' });
        r.sockets[1] = ws;
        ws._room = code; ws._seat = 1;
        r.game = new DurakGame();
        send(r.sockets[0], { t: 'start' });
        send(r.sockets[1], { t: 'start' });
        broadcastState(r);
        break;
      }
      case 'act': {
        if (!room || !room.game) return;
        const err = room.game.act(ws._seat, m.a || {});
        if (err) send(ws, { t: 'err', msg: err });
        else broadcastState(room);
        break;
      }
      case 'again': {
        if (!room) return;
        room.again[ws._seat] = true;
        const peer = room.sockets[ws._seat === 0 ? 1 : 0];
        if (room.again[0] && room.again[1]) {
          room.again = [false, false];
          room.game = new DurakGame();
          broadcastState(room);
        } else {
          send(peer, { t: 'again_ask' });
          send(ws, { t: 'again_wait' });
        }
        break;
      }
      case 'ping': send(ws, { t: 'pong' }); break;
    }
  });

  ws.on('close', () => leaveRoom(ws));
});

/* мёртвые соединения */
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws._alive) { leaveRoom(ws); return ws.terminate(); }
    ws._alive = false;
    ws.ping();
  });
}, 30000);

server.listen(PORT, () => console.log(`card-academy server: http://localhost:${PORT}`));
