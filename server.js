const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const {
  CHARACTERS,
  DEFAULT_RULES,
  QUICK_TAUNTS,
  AI_NAMES
} = require('./game/constants');
const {
  initDeckGame,
  startDeckRound,
  mustChallenge,
  playCards,
  callLiarDeck,
  pullTrigger
} = require('./game/deckEngine');
const {
  initDiceGame,
  startDiceRound,
  placeBid,
  callLiarDice,
  drinkPoison
} = require('./game/diceEngine');
const { decideDeckAction, decideDiceAction } = require('./game/aiPlayer');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 25000
});

app.use(
  '/assets',
  express.static(path.join(__dirname, 'public/assets'), { maxAge: '7d', immutable: true })
);
app.use(
  '/vendor/three',
  express.static(path.join(__dirname, 'node_modules/three/build'), { maxAge: '7d', immutable: true })
);
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, uptime: process.uptime() });
});

/** @type {Map<string, any>} */
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getAvailableCharacterId(room) {
  const used = new Set(room.players.map((p) => p.characterId));
  const free = CHARACTERS.find((c) => !used.has(c.id));
  return free ? free.id : CHARACTERS[room.players.length % CHARACTERS.length].id;
}

function clearRoomTimers(room) {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
  if (room.nextRoundTimer) {
    clearTimeout(room.nextRoundTimer);
    room.nextRoundTimer = null;
  }
  if (room.penaltyAutoTimer) {
    clearTimeout(room.penaltyAutoTimer);
    room.penaltyAutoTimer = null;
  }
}

function addLog(room, text, type = 'info') {
  room.logs.push({
    id: Date.now() + Math.random(),
    text,
    type,
    ts: Date.now()
  });
  if (room.logs.length > 30) {
    room.logs.shift();
  }
}

/**
 * 为特定视角生成脱敏后的房间状态
 */
function buildClientState(room, viewerId) {
  const game = room.game;
  const players = room.players.map((p) => {
    const isSelf = p.id === viewerId;
    const base = {
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      isAI: p.isAI,
      isHost: p.id === room.hostId,
      connected: p.isAI ? true : Boolean(p.socketId),
      alive: p.alive !== false
    };

    if (game) {
      if (game.mode === 'deck') {
        base.cardCount = p.hand ? p.hand.length : 0;
        base.hand = isSelf ? [...(p.hand || [])] : null;
        base.revolver = p.revolver
          ? {
              chambers: p.revolver.chambers,
              bullets: p.revolver.bullets,
              firedCount: p.revolver.firedCount
            }
          : null;
      } else if (game.mode === 'dice') {
        base.diceCount = p.dice ? p.dice.length : 0;
        base.dice = isSelf ? [...(p.dice || [])] : null;
        base.poisonDrunk = p.poisonDrunk || 0;
        base.maxPoison = p.maxPoison || room.rules.maxPoison;
      }
    }

    return base;
  });

  let publicGame = null;
  if (game) {
    const currentPlayer = room.players[game.turnIndex];
    if (game.mode === 'deck') {
      publicGame = {
        mode: 'deck',
        roundNumber: game.roundNumber,
        phase: game.phase,
        targetCard: game.targetCard,
        turnPlayerId: currentPlayer ? currentPlayer.id : null,
        mustChallenge: mustChallenge(room),
        pileCount: game.pileCount,
        lastPlay: game.lastPlay
          ? {
              playerId: game.lastPlay.playerId,
              playerName: game.lastPlay.playerName,
              count: game.lastPlay.count
            }
          : null,
        pendingPenalty: game.pendingPenalty,
        lastShotResult: game.lastShotResult,
        winnerId: game.winnerId
      };
    } else if (game.mode === 'dice') {
      publicGame = {
        mode: 'dice',
        roundNumber: game.roundNumber,
        phase: game.phase,
        turnPlayerId: currentPlayer ? currentPlayer.id : null,
        currentBid: game.currentBid,
        totalDiceInPlay: game.totalDiceInPlay,
        pendingPenalty: game.pendingPenalty,
        lastPoisonResult: game.lastPoisonResult,
        winnerId: game.winnerId
      };
    }
  }

  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status, // 'lobby' | 'playing'
    rules: room.rules,
    players,
    game: publicGame,
    logs: room.logs.slice(-10),
    characters: CHARACTERS,
    quickTaunts: QUICK_TAUNTS
  };
}

function broadcastRoom(room) {
  room.players.forEach((p) => {
    if (!p.isAI && p.socketId) {
      io.to(p.socketId).emit('room_state', buildClientState(room, p.id));
    }
  });
}

function emitRoomEvent(room, eventName, payload) {
  io.to(room.code).emit(eventName, payload);
}

/**
 * 调度 AI 行动或自动惩罚
 */
function scheduleAutomation(room) {
  clearRoomTimers(room);
  if (room.status !== 'playing' || !room.game) return;

  const game = room.game;

  // 1) 游戏结束
  if (game.phase === 'finished') return;

  // 2) 扣扳机 / 喝毒药后的短暂展示期 -> 开启下一轮
  if (game.phase === 'shot_result' || game.phase === 'poison_result') {
    room.nextRoundTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.status !== 'playing') return;
      const victimId = game.pendingPenalty?.victimId;
      const victim = room.players.find((p) => p.id === victimId);
      const nextStarter = victim && victim.alive ? victim.id : null;

      if (game.mode === 'deck') {
        startDeckRound(room, nextStarter);
        addLog(room, `第 ${game.roundNumber} 轮开始！本轮目标牌：【${game.targetCard}】`, 'round');
        emitRoomEvent(room, 'sfx', { type: 'deal' });
      } else {
        startDiceRound(room, nextStarter);
        addLog(room, `第 ${game.roundNumber} 轮摇骰完成！全场共 ${game.totalDiceInPlay} 颗骰子`, 'round');
        emitRoomEvent(room, 'sfx', { type: 'roll' });
      }

      broadcastRoom(room);
      scheduleAutomation(room);
    }, 2800);
    return;
  }

  // 3) 惩罚阶段：左轮扣扳机 或 喝毒药
  if (game.phase === 'roulette' || game.phase === 'poison') {
    const victimId = game.pendingPenalty?.victimId;
    const victim = room.players.find((p) => p.id === victimId);
    if (!victim) return;

    const delayMs = victim.isAI ? 2200 : 9500; // AI 2.2秒执行，真人 9.5 秒超时自动执行防卡房
    room.penaltyAutoTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.status !== 'playing') return;
      if (game.phase === 'roulette') {
        executeTrigger(room, victim.id);
      } else if (game.phase === 'poison') {
        executePoison(room, victim.id);
      }
    }, delayMs);
    return;
  }

  // 4) 正常回合中，如果轮到 AI
  if (game.phase === 'playing') {
    const current = room.players[game.turnIndex];
    if (!current || !current.isAI) return;

    const thinkMs = 1100 + Math.floor(Math.random() * 900);
    room.aiTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.status !== 'playing' || game.phase !== 'playing') return;
      const nowTurn = room.players[game.turnIndex];
      if (!nowTurn || nowTurn.id !== current.id) return;

      // 偶尔让 AI 盯一下别人或发句嘲讽，增加趣味性
      if (Math.random() < 0.22) {
        const taunt = QUICK_TAUNTS[Math.floor(Math.random() * QUICK_TAUNTS.length)];
        emitRoomEvent(room, 'player_taunt', {
          playerId: current.id,
          playerName: current.name,
          text: taunt.text,
          emoji: taunt.emoji
        });
      }

      if (game.mode === 'deck') {
        const decision = decideDeckAction(room, current);
        if (decision.action === 'call_liar') {
          executeCallLiarDeck(room, current.id);
        } else {
          executePlayCards(room, current.id, decision.cardIndices);
        }
      } else if (game.mode === 'dice') {
        const decision = decideDiceAction(room, current);
        if (decision.action === 'call_liar') {
          executeCallLiarDice(room, current.id);
        } else {
          executePlaceBid(room, current.id, decision.quantity, decision.face);
        }
      }
    }, thinkMs);
  }
}

function executePlayCards(room, playerId, cardIndices) {
  const res = playCards(room, playerId, cardIndices);
  if (res.error) return res;

  addLog(room, `${res.playerName} 扣下了 ${res.playedCount} 张「${room.game.targetCard}」`, 'play');
  emitRoomEvent(room, 'sfx', { type: 'card' });
  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function executeCallLiarDeck(room, challengerId) {
  const challenger = room.players.find((p) => p.id === challengerId);
  const res = callLiarDeck(room, challengerId);
  if (res.error) return res;

  const { accusedId, wasLying, revealedCards } = res.penalty;
  const accused = room.players.find((p) => p.id === accusedId);

  addLog(
    room,
    `${challenger?.name} 大喊「LIAR!」掀开了 ${accused?.name} 的牌：[${revealedCards.join(', ')}] — ${
      wasLying ? '抓到撒谎！' : '冤枉好人！'
    }`,
    'liar'
  );
  emitRoomEvent(room, 'liar_banner', {
    challengerName: challenger?.name,
    accusedName: accused?.name,
    wasLying,
    mode: 'deck'
  });
  emitRoomEvent(room, 'sfx', { type: 'liar' });
  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function executeTrigger(room, playerId) {
  const res = pullTrigger(room, playerId);
  if (res.error) return res;

  const { victimName, survived, firedCount, chambers } = res.shotResult;
  if (survived) {
    addLog(room, `咔哒！${victimName} 躲过一劫（第 ${firedCount}/${chambers} 发空枪）`, 'survive');
    emitRoomEvent(room, 'sfx', { type: 'click' });
  } else {
    addLog(room, `砰！！实弹击发，${victimName} 倒在了酒馆牌桌上！`, 'death');
    emitRoomEvent(room, 'sfx', { type: 'gunshot' });
  }

  if (res.gameOver) {
    const winner = room.players.find((p) => p.id === res.winnerId);
    addLog(room, `游戏结束！最后的赢家是：${winner?.name || '无'}`, 'win');
  }

  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function executePlaceBid(room, playerId, quantity, face) {
  const res = placeBid(room, playerId, quantity, face);
  if (res.error) return res;

  addLog(room, `${res.bid.playerName} 叫骰：${res.bid.quantity} 个 ${res.bid.face} 点`, 'play');
  emitRoomEvent(room, 'sfx', { type: 'bid' });
  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function executeCallLiarDice(room, challengerId) {
  const challenger = room.players.find((p) => p.id === challengerId);
  const res = callLiarDice(room, challengerId);
  if (res.error) return res;

  const { bid, actualCount, wasLying } = res.penalty;
  addLog(
    room,
    `${challenger?.name} 质疑「LIAR!」全场共 ${actualCount} 个 ${bid.face} 点（叫了 ${bid.quantity} 个）— ${
      wasLying ? '吹牛被抓！' : '质疑失败！'
    }`,
    'liar'
  );
  emitRoomEvent(room, 'liar_banner', {
    challengerName: challenger?.name,
    accusedName: bid.playerName,
    wasLying,
    mode: 'dice'
  });
  emitRoomEvent(room, 'sfx', { type: 'liar' });
  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function executePoison(room, playerId) {
  const res = drinkPoison(room, playerId);
  if (res.error) return res;

  const { victimName, survived, poisonDrunk, maxPoison } = res.poisonResult;
  if (survived) {
    addLog(room, `${victimName} 喝下第 ${poisonDrunk}/${maxPoison} 瓶毒药，摇摇晃晃活了下来…`, 'survive');
    emitRoomEvent(room, 'sfx', { type: 'poison' });
  } else {
    addLog(room, `${victimName} 喝下第 ${poisonDrunk}/${maxPoison} 瓶毒药，毒发倒地出局！`, 'death');
    emitRoomEvent(room, 'sfx', { type: 'death' });
  }

  if (res.gameOver) {
    const winner = room.players.find((p) => p.id === res.winnerId);
    addLog(room, `游戏结束！酒馆最终幸存者：${winner?.name || '无'}`, 'win');
  }

  broadcastRoom(room);
  scheduleAutomation(room);
  return res;
}

function getRoomAndPlayer(socket) {
  const { roomCode, clientId } = socket.data || {};
  if (!roomCode || !clientId) return {};
  const room = rooms.get(roomCode);
  if (!room) return {};
  const player = room.players.find((p) => p.id === clientId);
  return { room, player };
}

function cleanupEmptyRoom(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const hasConnectedHuman = room.players.some((p) => !p.isAI && p.socketId);
  if (!hasConnectedHuman) {
    // 延迟 60 秒销毁，允许微信切屏短时间重连
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    room.cleanupTimer = setTimeout(() => {
      const latest = rooms.get(roomCode);
      if (!latest) return;
      const stillAlive = latest.players.some((p) => !p.isAI && p.socketId);
      if (!stillAlive) {
        clearRoomTimers(latest);
        rooms.delete(roomCode);
      }
    }, 60000);
  }
}

io.on('connection', (socket) => {
  // 创建房间
  socket.on('create_room', ({ name, clientId }, cb) => {
    const cleanName = String(name || '').trim().slice(0, 12) || '神秘赌客';
    const uid = String(clientId || socket.id);
    const code = generateRoomCode();

    const room = {
      code,
      hostId: uid,
      status: 'lobby',
      rules: { ...DEFAULT_RULES },
      players: [
        {
          id: uid,
          socketId: socket.id,
          name: cleanName,
          characterId: CHARACTERS[0].id,
          isAI: false,
          alive: true
        }
      ],
      game: null,
      logs: [],
      aiTimer: null,
      nextRoundTimer: null,
      penaltyAutoTimer: null,
      cleanupTimer: null
    };

    rooms.set(code, room);
    socket.data = { roomCode: code, clientId: uid };
    socket.join(code);

    addLog(room, `${cleanName} 开设了地下酒馆包厢 [${code}]`, 'info');
    broadcastRoom(room);
    if (cb) cb({ ok: true, code });
  });

  // 加入或重连房间
  socket.on('join_room', ({ code, name, clientId }, cb) => {
    const roomCode = String(code || '').trim().toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) {
      if (cb) cb({ error: '房间不存在或已解散，请检查房间号' });
      return;
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const uid = String(clientId || socket.id);
    const cleanName = String(name || '').trim().slice(0, 12) || '酒馆来客';

    // 检查是否已在房间内（微信切屏重连）
    const existing = room.players.find((p) => p.id === uid);
    if (existing) {
      existing.socketId = socket.id;
      if (cleanName && cleanName !== '酒馆来客') {
        existing.name = cleanName;
      }
      socket.data = { roomCode, clientId: uid };
      socket.join(roomCode);
      broadcastRoom(room);
      if (cb) cb({ ok: true, code: roomCode, reconnected: true });
      return;
    }

    if (room.status !== 'lobby') {
      if (cb) cb({ error: '该房间已经开局了，请等这一局结束再加入' });
      return;
    }

    if (room.players.length >= 4) {
      if (cb) cb({ error: '房间已满（最多 4 人）' });
      return;
    }

    room.players.push({
      id: uid,
      socketId: socket.id,
      name: cleanName,
      characterId: getAvailableCharacterId(room),
      isAI: false,
      alive: true
    });

    socket.data = { roomCode, clientId: uid };
    socket.join(roomCode);
    addLog(room, `${cleanName} 推开了酒馆大门`, 'info');
    broadcastRoom(room);
    if (cb) cb({ ok: true, code: roomCode });
  });

  // 切换角色
  socket.on('select_character', ({ characterId }, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.status !== 'lobby') return;
    if (!CHARACTERS.some((c) => c.id === characterId)) return;

    const occupied = room.players.find((p) => p.id !== player.id && p.characterId === characterId);
    if (occupied) {
      if (cb) cb({ error: '该角色已被其他玩家选择' });
      return;
    }
    player.characterId = characterId;
    broadcastRoom(room);
    if (cb) cb({ ok: true });
  });

  // 房主修改规则
  socket.on('update_rules', (partialRules, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.hostId !== player.id || room.status !== 'lobby') return;

    const next = { ...room.rules };
    if (partialRules.mode === 'deck' || partialRules.mode === 'dice') {
      next.mode = partialRules.mode;
    }
    if (partialRules.chambers !== undefined) {
      next.chambers = Math.max(4, Math.min(8, Number(partialRules.chambers) || 6));
      if (next.bullets >= next.chambers) next.bullets = next.chambers - 1;
    }
    if (partialRules.bullets !== undefined) {
      next.bullets = Math.max(1, Math.min(next.chambers - 1, Number(partialRules.bullets) || 1));
    }
    if (partialRules.handSize !== undefined) {
      next.handSize = Math.max(4, Math.min(6, Number(partialRules.handSize) || 5));
    }
    if (partialRules.diceCount !== undefined) {
      next.diceCount = Math.max(3, Math.min(6, Number(partialRules.diceCount) || 5));
    }
    if (partialRules.maxPoison !== undefined) {
      next.maxPoison = Math.max(1, Math.min(3, Number(partialRules.maxPoison) || 2));
    }
    if (partialRules.onesWild !== undefined) {
      next.onesWild = Boolean(partialRules.onesWild);
    }

    room.rules = next;
    broadcastRoom(room);
    if (cb) cb({ ok: true });
  });

  // 房主添加 AI
  socket.on('add_ai', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.hostId !== player.id || room.status !== 'lobby') return;
    if (room.players.length >= 4) {
      if (cb) cb({ error: '房间已满 4 人' });
      return;
    }

    const usedNames = new Set(room.players.map((p) => p.name));
    const aiName = AI_NAMES.find((n) => !usedNames.has(n)) || `酒馆机器人 ${room.players.length}`;
    room.players.push({
      id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      socketId: null,
      name: aiName,
      characterId: getAvailableCharacterId(room),
      isAI: true,
      alive: true
    });

    addLog(room, `加入了补位机器人：${aiName}`, 'info');
    broadcastRoom(room);
    if (cb) cb({ ok: true });
  });

  // 房主移除 AI 或踢人
  socket.on('remove_player', ({ targetId }, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.hostId !== player.id || room.status !== 'lobby') return;
    if (targetId === player.id) return;

    const idx = room.players.findIndex((p) => p.id === targetId);
    if (idx === -1) return;
    const removed = room.players[idx];
    room.players.splice(idx, 1);

    if (!removed.isAI && removed.socketId) {
      io.to(removed.socketId).emit('kicked', { reason: '你已被房主请出酒馆' });
      const targetSocket = io.sockets.sockets.get(removed.socketId);
      if (targetSocket) {
        targetSocket.leave(room.code);
        targetSocket.data = {};
      }
    }

    broadcastRoom(room);
    if (cb) cb({ ok: true });
  });

  // 房主开始游戏
  socket.on('start_game', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.hostId !== player.id) return;
    if (room.players.length < 2) {
      if (cb) cb({ error: '至少需要 2 名玩家（可点击“+ 添加AI”快速开局）' });
      return;
    }

    clearRoomTimers(room);
    room.status = 'playing';
    room.logs = [];

    if (room.rules.mode === 'deck') {
      initDeckGame(room);
      addLog(
        room,
        `【骗子牌】开局！第 1 轮目标牌：【${room.game.targetCard}】（弹巢 ${room.rules.chambers} 发 / ${room.rules.bullets} 实弹）`,
        'round'
      );
      emitRoomEvent(room, 'sfx', { type: 'deal' });
    } else {
      initDiceGame(room);
      addLog(
        room,
        `【骗子骰子】开局！每人 ${room.rules.diceCount} 颗骰子，全场共 ${room.game.totalDiceInPlay} 颗`,
        'round'
      );
      emitRoomEvent(room, 'sfx', { type: 'roll' });
    }

    broadcastRoom(room);
    scheduleAutomation(room);
    if (cb) cb({ ok: true });
  });

  // 返回大厅（再来一局前可换模式/调规则）
  socket.on('return_lobby', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || room.hostId !== player.id) return;

    clearRoomTimers(room);
    room.status = 'lobby';
    room.game = null;
    room.players.forEach((p) => {
      p.alive = true;
    });
    addLog(room, '房主已将大家带回包厢大厅', 'info');
    broadcastRoom(room);
    if (cb) cb({ ok: true });
  });

  // === 骗子牌操作 ===
  socket.on('deck_play', ({ cardIndices }, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executePlayCards(room, player.id, cardIndices);
    if (cb) cb(res);
  });

  socket.on('deck_call_liar', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executeCallLiarDeck(room, player.id);
    if (cb) cb(res);
  });

  socket.on('deck_pull_trigger', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executeTrigger(room, player.id);
    if (cb) cb(res);
  });

  // === 骗子骰子操作 ===
  socket.on('dice_bid', ({ quantity, face }, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executePlaceBid(room, player.id, quantity, face);
    if (cb) cb(res);
  });

  socket.on('dice_call_liar', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executeCallLiarDice(room, player.id);
    if (cb) cb(res);
  });

  socket.on('dice_drink_poison', (_, cb) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const res = executePoison(room, player.id);
    if (cb) cb(res);
  });

  // === 互动：快捷嘲讽 / 聊天 ===
  socket.on('send_taunt', ({ text, emoji }) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    const cleanText = String(text || '').trim().slice(0, 36);
    if (!cleanText) return;
    emitRoomEvent(room, 'player_taunt', {
      playerId: player.id,
      playerName: player.name,
      text: cleanText,
      emoji: String(emoji || '💬').slice(0, 4)
    });
  });

  // === 互动：恶搞“死死盯人”特效 ===
  socket.on('stare_at', ({ targetId }) => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player || targetId === player.id) return;
    const target = room.players.find((p) => p.id === targetId);
    if (!target) return;
    emitRoomEvent(room, 'player_stare', {
      fromId: player.id,
      fromName: player.name,
      targetId: target.id,
      targetName: target.name
    });
  });

  // 主动退出房间
  socket.on('leave_room', () => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;

    socket.leave(room.code);
    socket.data = {};

    if (room.status === 'lobby') {
      room.players = room.players.filter((p) => p.id !== player.id);
      if (room.hostId === player.id) {
        const nextHuman = room.players.find((p) => !p.isAI);
        if (nextHuman) room.hostId = nextHuman.id;
      }
      addLog(room, `${player.name} 离开了酒馆`, 'info');
      broadcastRoom(room);
      cleanupEmptyRoom(room.code);
    } else {
      player.socketId = null;
      broadcastRoom(room);
      cleanupEmptyRoom(room.code);
    }
  });

  // 断线处理（保留座位支持微信切屏重连）
  socket.on('disconnect', () => {
    const { room, player } = getRoomAndPlayer(socket);
    if (!room || !player) return;
    if (player.socketId === socket.id) {
      player.socketId = null;
      broadcastRoom(room);
      cleanupEmptyRoom(room.code);
    }
  });
});

server.listen(PORT, () => {
  console.log(`🥃 骗子酒馆 (Liar's Bar Web) 已启动: http://localhost:${PORT}`);
});
