function rollDice(count) {
  const res = [];
  for (let i = 0; i < count; i++) {
    res.push(Math.floor(Math.random() * 6) + 1);
  }
  return res.sort((a, b) => a - b);
}

/**
 * 初始化整局骗子骰子游戏
 */
function initDiceGame(room) {
  const maxPoison = Math.max(1, Math.min(3, Number(room.rules.maxPoison) || 2));
  room.players.forEach((p) => {
    p.alive = true;
    p.dice = [];
    p.poisonDrunk = 0;
    p.maxPoison = maxPoison;
  });

  room.game = {
    mode: 'dice',
    roundNumber: 0,
    phase: 'playing', // 'playing' | 'poison' | 'poison_result' | 'finished'
    turnIndex: 0,
    currentBid: null, // { playerId, playerName, quantity, face }
    totalDiceInPlay: 0,
    pendingPenalty: null, // { victimId, challengerId, bidderId, bid, actualCount, allDice }
    lastPoisonResult: null,
    winnerId: null
  };

  startDiceRound(room);
}

/**
 * 开始新小局摇骰子
 */
function startDiceRound(room, startPlayerId = null) {
  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    room.game.phase = 'finished';
    room.game.winnerId = alivePlayers[0]?.id || null;
    return;
  }

  const diceCount = Math.max(3, Math.min(6, Number(room.rules.diceCount) || 5));
  room.game.roundNumber += 1;
  room.game.phase = 'playing';
  room.game.currentBid = null;
  room.game.pendingPenalty = null;
  room.game.lastPoisonResult = null;
  room.game.totalDiceInPlay = alivePlayers.length * diceCount;

  room.players.forEach((p) => {
    p.dice = p.alive ? rollDice(diceCount) : [];
  });

  if (startPlayerId) {
    const idx = room.players.findIndex((p) => p.id === startPlayerId && p.alive);
    if (idx !== -1) {
      room.game.turnIndex = idx;
      return;
    }
  }
  const firstAlive = room.players.findIndex((p) => p.alive);
  room.game.turnIndex = firstAlive >= 0 ? firstAlive : 0;
}

function findNextAliveIndex(room, fromIndex) {
  const len = room.players.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (fromIndex + offset) % len;
    if (room.players[idx].alive) return idx;
  }
  return -1;
}

/**
 * 校验叫骰是否合法
 */
function isValidBid(currentBid, quantity, face, totalDiceInPlay) {
  const q = Number(quantity);
  const f = Number(face);
  if (!Number.isInteger(q) || !Number.isInteger(f)) return false;
  if (q < 1 || q > totalDiceInPlay) return false;
  if (f < 1 || f > 6) return false;
  if (!currentBid) return true;
  if (q > currentBid.quantity) return true;
  if (q === currentBid.quantity && f > currentBid.face) return true;
  return false;
}

/**
 * 玩家叫骰
 */
function placeBid(room, playerId, quantity, face) {
  const game = room.game;
  if (!game || game.mode !== 'dice' || game.phase !== 'playing') {
    return { error: '当前不能叫骰' };
  }
  const currentPlayer = room.players[game.turnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { error: '还没轮到你叫骰' };
  }
  if (!isValidBid(game.currentBid, quantity, face, game.totalDiceInPlay)) {
    return { error: '叫骰数量必须更大，或数量相同且点数更大' };
  }

  game.currentBid = {
    playerId: currentPlayer.id,
    playerName: currentPlayer.name,
    quantity: Number(quantity),
    face: Number(face)
  };

  game.turnIndex = findNextAliveIndex(room, game.turnIndex);
  return { ok: true, bid: game.currentBid };
}

/**
 * 质疑上一位叫骰（LIAR!）
 */
function callLiarDice(room, challengerId) {
  const game = room.game;
  if (!game || game.mode !== 'dice' || game.phase !== 'playing') {
    return { error: '当前不能质疑' };
  }
  if (!game.currentBid) {
    return { error: '还没有人叫骰，无法质疑' };
  }
  const currentPlayer = room.players[game.turnIndex];
  if (!currentPlayer || currentPlayer.id !== challengerId) {
    return { error: '还没轮到你行动' };
  }

  const bid = game.currentBid;
  const onesWild = Boolean(room.rules.onesWild);
  let actualCount = 0;
  const allDice = [];

  room.players.forEach((p) => {
    if (!p.alive) return;
    const matchedIndices = [];
    p.dice.forEach((d, i) => {
      const isMatch = d === bid.face || (onesWild && bid.face !== 1 && d === 1);
      if (isMatch) {
        actualCount += 1;
        matchedIndices.push(i);
      }
    });
    allDice.push({
      playerId: p.id,
      playerName: p.name,
      dice: [...p.dice],
      matchedIndices
    });
  });

  // 如果实际数量 < 叫骰数量，说明叫骰者吹牛；否则质疑者输
  const wasLying = actualCount < bid.quantity;
  const victimId = wasLying ? bid.playerId : challengerId;

  game.phase = 'poison';
  game.pendingPenalty = {
    victimId,
    challengerId,
    bidderId: bid.playerId,
    wasLying,
    bid,
    actualCount,
    onesWild,
    allDice
  };

  return { ok: true, penalty: game.pendingPenalty };
}

/**
 * 受罚者喝下毒药
 */
function drinkPoison(room, playerId) {
  const game = room.game;
  if (!game || game.mode !== 'dice' || game.phase !== 'poison' || !game.pendingPenalty) {
    return { error: '当前无需喝毒药' };
  }
  if (game.pendingPenalty.victimId !== playerId) {
    return { error: '不是你接受惩罚' };
  }

  const victim = room.players.find((p) => p.id === playerId);
  if (!victim) return { error: '玩家不存在' };

  victim.poisonDrunk += 1;
  const survived = victim.poisonDrunk < victim.maxPoison;
  if (!survived) {
    victim.alive = false;
  }

  game.lastPoisonResult = {
    victimId: victim.id,
    victimName: victim.name,
    survived,
    poisonDrunk: victim.poisonDrunk,
    maxPoison: victim.maxPoison
  };

  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    game.phase = 'finished';
    game.winnerId = alivePlayers[0]?.id || null;
  } else {
    game.phase = 'poison_result';
  }

  return {
    ok: true,
    poisonResult: game.lastPoisonResult,
    gameOver: game.phase === 'finished',
    winnerId: game.winnerId
  };
}

module.exports = {
  initDiceGame,
  startDiceRound,
  isValidBid,
  placeBid,
  callLiarDice,
  drinkPoison
};
