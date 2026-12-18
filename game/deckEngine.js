const { TARGET_CARDS } = require('./constants');

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 为玩家初始化左轮手枪弹巢
 */
function createRevolver(chambers, bullets) {
  const safeChambers = Math.max(4, Math.min(8, Number(chambers) || 6));
  const safeBullets = Math.max(1, Math.min(safeChambers - 1, Number(bullets) || 1));
  const slots = Array(safeChambers).fill(false);
  for (let i = 0; i < safeBullets; i++) {
    slots[i] = true;
  }
  return {
    chambers: safeChambers,
    bullets: safeBullets,
    slots: shuffle(slots),
    firedCount: 0
  };
}

/**
 * 构建一副骗子牌组（确保够发所有存活玩家）
 */
function buildDeck(aliveCount, handSize) {
  const needed = aliveCount * handSize;
  const perSuit = needed > 20 ? Math.ceil((needed - 2) / 3) + 1 : 6;
  const deck = [];
  for (let i = 0; i < perSuit; i++) {
    deck.push('A', 'K', 'Q');
  }
  deck.push('JOKER', 'JOKER');
  return shuffle(deck);
}

/**
 * 初始化整局骗子牌游戏
 */
function initDeckGame(room) {
  const { chambers, bullets } = room.rules;
  room.players.forEach((p) => {
    p.alive = true;
    p.hand = [];
    p.revolver = createRevolver(chambers, bullets);
  });

  room.game = {
    mode: 'deck',
    roundNumber: 0,
    phase: 'playing', // 'playing' | 'reveal' | 'roulette' | 'finished'
    targetCard: 'A',
    turnIndex: 0,
    lastPlay: null,      // { playerId, playerName, cards: [], count }
    pileCount: 0,
    pendingPenalty: null, // { victimId, challengerId, accusedId, wasLying, revealedCards }
    lastShotResult: null, // { victimId, victimName, survived, firedCount, chambers }
    winnerId: null
  };

  startDeckRound(room);
}

/**
 * 开始骗子牌新小局（发牌 + 随机目标牌）
 */
function startDeckRound(room, startPlayerId = null) {
  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    room.game.phase = 'finished';
    room.game.winnerId = alivePlayers[0]?.id || null;
    return;
  }

  room.game.roundNumber += 1;
  room.game.phase = 'playing';
  room.game.targetCard = TARGET_CARDS[Math.floor(Math.random() * TARGET_CARDS.length)];
  room.game.lastPlay = null;
  room.game.pileCount = 0;
  room.game.pendingPenalty = null;
  room.game.lastShotResult = null;

  const handSize = Math.max(4, Math.min(6, Number(room.rules.handSize) || 5));
  const deck = buildDeck(alivePlayers.length, handSize);

  let cursor = 0;
  room.players.forEach((p) => {
    if (p.alive) {
      p.hand = deck.slice(cursor, cursor + handSize);
      cursor += handSize;
    } else {
      p.hand = [];
    }
  });

  // 决定先手玩家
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

/**
 * 找到下一个存活且有手牌的玩家索引
 */
function findNextActivePlayerIndex(room, fromIndex) {
  const len = room.players.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (fromIndex + offset) % len;
    const p = room.players[idx];
    if (p.alive && p.hand.length > 0) {
      return idx;
    }
  }
  return -1;
}

/**
 * 判断当前轮到者是否被强制只能质疑（除了自己之外其他存活者都已打空手牌）
 */
function mustChallenge(room) {
  if (!room.game || room.game.mode !== 'deck' || !room.game.lastPlay) return false;
  const currentPlayer = room.players[room.game.turnIndex];
  if (!currentPlayer) return false;
  const othersWithCards = room.players.filter(
    (p) => p.alive && p.id !== currentPlayer.id && p.hand.length > 0
  );
  return othersWithCards.length === 0;
}

/**
 * 玩家出牌
 */
function playCards(room, playerId, cardIndices) {
  const game = room.game;
  if (!game || game.mode !== 'deck' || game.phase !== 'playing') {
    return { error: '当前阶段不能出牌' };
  }
  const currentPlayer = room.players[game.turnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { error: '还没轮到你出牌' };
  }
  if (mustChallenge(room)) {
    return { error: '其他玩家都已打空手牌，你必须质疑上一手！' };
  }
  if (!Array.isArray(cardIndices) || cardIndices.length < 1) {
    return { error: '请至少选择 1 张牌' };
  }
  const maxPlay = Math.min(3, room.rules.maxPlayCards || 3);
  if (cardIndices.length > maxPlay) {
    return { error: `每次最多出 ${maxPlay} 张牌` };
  }

  // 去重并校验索引合法性
  const uniqueIdx = [...new Set(cardIndices.map(Number))];
  if (uniqueIdx.length !== cardIndices.length) {
    return { error: '手牌选择无效' };
  }
  if (uniqueIdx.some((i) => !Number.isInteger(i) || i < 0 || i >= currentPlayer.hand.length)) {
    return { error: '手牌索引越界' };
  }

  // 从手牌抽出
  const playedCards = uniqueIdx.map((i) => currentPlayer.hand[i]);
  uniqueIdx.sort((a, b) => b - a).forEach((i) => currentPlayer.hand.splice(i, 1));

  game.lastPlay = {
    playerId: currentPlayer.id,
    playerName: currentPlayer.name,
    cards: playedCards,
    count: playedCards.length
  };
  game.pileCount += playedCards.length;

  // 推进回合
  const nextIdx = findNextActivePlayerIndex(room, game.turnIndex);
  if (nextIdx === -1) {
    // 极端情况：所有人都没牌了，自动由下一位存活玩家质疑当前出牌者
    const aliveList = room.players.filter((p) => p.alive);
    const challenger = aliveList.find((p) => p.id !== currentPlayer.id) || currentPlayer;
    return callLiarDeck(room, challenger.id, true);
  }

  game.turnIndex = nextIdx;
  return {
    ok: true,
    playedCount: playedCards.length,
    playerName: currentPlayer.name
  };
}

/**
 * 质疑上一手（LIAR!）
 */
function callLiarDeck(room, challengerId, isForcedAuto = false) {
  const game = room.game;
  if (!game || game.mode !== 'deck' || game.phase !== 'playing') {
    return { error: '当前不能质疑' };
  }
  if (!game.lastPlay) {
    return { error: '桌上还没有牌可以质疑' };
  }
  const currentPlayer = room.players[game.turnIndex];
  if (!isForcedAuto && (!currentPlayer || currentPlayer.id !== challengerId)) {
    return { error: '还没轮到你行动' };
  }

  const accusedId = game.lastPlay.playerId;
  const revealedCards = [...game.lastPlay.cards];
  const target = game.targetCard;

  // 只要有一张既不是目标牌也不是 JOKER，就是撒谎
  const wasLying = revealedCards.some((c) => c !== target && c !== 'JOKER');
  const victimId = wasLying ? accusedId : challengerId;

  game.phase = 'roulette';
  game.pendingPenalty = {
    victimId,
    challengerId,
    accusedId,
    wasLying,
    revealedCards,
    targetCard: target
  };

  return {
    ok: true,
    penalty: game.pendingPenalty
  };
}

/**
 * 受罚者扣动左轮扳机
 */
function pullTrigger(room, playerId) {
  const game = room.game;
  if (!game || game.mode !== 'deck' || game.phase !== 'roulette' || !game.pendingPenalty) {
    return { error: '当前无需扣动扳机' };
  }
  if (game.pendingPenalty.victimId !== playerId) {
    return { error: '不是你接受惩罚' };
  }

  const victim = room.players.find((p) => p.id === playerId);
  if (!victim) return { error: '玩家不存在' };

  const rev = victim.revolver;
  const hitBullet = Boolean(rev.slots[rev.firedCount]);
  rev.firedCount += 1;

  let survived = true;
  if (hitBullet) {
    victim.alive = false;
    survived = false;
  }

  game.lastShotResult = {
    victimId: victim.id,
    victimName: victim.name,
    survived,
    firedCount: rev.firedCount,
    chambers: rev.chambers,
    bullets: rev.bullets
  };

  // 检查游戏是否结束
  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    game.phase = 'finished';
    game.winnerId = alivePlayers[0]?.id || null;
  } else {
    game.phase = 'shot_result';
  }

  return {
    ok: true,
    shotResult: game.lastShotResult,
    gameOver: game.phase === 'finished',
    winnerId: game.winnerId
  };
}

module.exports = {
  initDeckGame,
  startDeckRound,
  mustChallenge,
  playCards,
  callLiarDeck,
  pullTrigger
};
