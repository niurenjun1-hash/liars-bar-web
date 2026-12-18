const { mustChallenge } = require('./deckEngine');

/**
 * 骗子牌 AI 决策：返回 { action: 'call_liar' } 或 { action: 'play', cardIndices: [...] }
 */
function decideDeckAction(room, aiPlayer) {
  const game = room.game;
  const target = game.targetCard;

  // 如果必须质疑
  if (mustChallenge(room)) {
    return { action: 'call_liar' };
  }

  // 决定是否质疑上一手
  if (game.lastPlay) {
    const lastCount = game.lastPlay.count;
    // 手里目标牌+小丑越多，对方吹牛概率越高
    const myValidCount = aiPlayer.hand.filter((c) => c === target || c === 'JOKER').length;
    let doubtProb = 0.14;
    if (lastCount === 2) doubtProb += 0.16;
    if (lastCount >= 3) doubtProb += 0.34;
    if (myValidCount >= 3) doubtProb += 0.22;
    if (game.pileCount >= 6) doubtProb += 0.15;

    if (Math.random() < Math.min(0.82, doubtProb)) {
      return { action: 'call_liar' };
    }
  }

  // 否则选择出牌（优先出真牌，没有真牌就挑 1~2 张假牌虚张声势）
  const validIndices = [];
  const bluffIndices = [];
  aiPlayer.hand.forEach((c, idx) => {
    if (c === target || c === 'JOKER') validIndices.push(idx);
    else bluffIndices.push(idx);
  });

  const maxPlay = Math.min(3, room.rules.maxPlayCards || 3, aiPlayer.hand.length);

  // 70% 概率老实出真牌（如果有的话）
  if (validIndices.length > 0 && Math.random() < 0.72) {
    const count = Math.min(validIndices.length, maxPlay, Math.random() < 0.65 ? 1 : 2);
    return { action: 'play', cardIndices: validIndices.slice(0, count) };
  }

  // 虚张声势（出假牌，或真假混出）
  const pool = bluffIndices.length > 0 ? bluffIndices : validIndices;
  const count = Math.min(pool.length, maxPlay, Math.random() < 0.7 ? 1 : 2);
  return { action: 'play', cardIndices: pool.slice(0, count) };
}

/**
 * 骗子骰子 AI 决策：返回 { action: 'call_liar' } 或 { action: 'bid', quantity, face }
 */
function decideDiceAction(room, aiPlayer) {
  const game = room.game;
  const onesWild = Boolean(room.rules.onesWild);
  const totalDice = game.totalDiceInPlay;
  const otherDiceCount = Math.max(0, totalDice - aiPlayer.dice.length);

  // 统计自己手里各点数数量
  const myCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  aiPlayer.dice.forEach((d) => {
    myCounts[d] += 1;
  });

  function estimateExpected(face) {
    const myMatch = myCounts[face] + (onesWild && face !== 1 ? myCounts[1] : 0);
    const otherProb = onesWild && face !== 1 ? 2 / 6 : 1 / 6;
    return myMatch + otherDiceCount * otherProb;
  }

  const bid = game.currentBid;
  if (!bid) {
    // 先手：挑自己手里最多的点数，稍微保守或略微虚张声势
    let bestFace = 2;
    let bestScore = -1;
    for (let f = 1; f <= 6; f++) {
      const score = estimateExpected(f);
      if (score > bestScore) {
        bestScore = score;
        bestFace = f;
      }
    }
    const q = Math.max(1, Math.min(totalDice, Math.round(bestScore - 0.2 + Math.random() * 0.9)));
    return { action: 'bid', quantity: q, face: bestFace };
  }

  // 如果已经叫到极限（全场总数个 6），只能质疑
  if (bid.quantity >= totalDice && bid.face >= 6) {
    return { action: 'call_liar' };
  }

  // 估算上一手吹牛概率
  const expectedCurrent = estimateExpected(bid.face);
  const overBid = bid.quantity - expectedCurrent;
  if (overBid >= 1.8 || (overBid >= 0.9 && Math.random() < 0.55) || Math.random() < 0.08) {
    return { action: 'call_liar' };
  }

  // 尝试找一个合理的加注
  // 1) 同数量更大点数
  let bestCandidate = null;
  let bestMargin = -999;
  for (let f = bid.face + 1; f <= 6; f++) {
    const margin = estimateExpected(f) - bid.quantity;
    if (margin > bestMargin) {
      bestMargin = margin;
      bestCandidate = { quantity: bid.quantity, face: f };
    }
  }
  // 2) 数量 + 1，任意点数
  if (bid.quantity + 1 <= totalDice) {
    for (let f = 1; f <= 6; f++) {
      const margin = estimateExpected(f) - (bid.quantity + 1);
      if (margin > bestMargin) {
        bestMargin = margin;
        bestCandidate = { quantity: bid.quantity + 1, face: f };
      }
    }
  }

  if (!bestCandidate || (bestMargin < -1.8 && Math.random() < 0.75)) {
    return { action: 'call_liar' };
  }

  return { action: 'bid', quantity: bestCandidate.quantity, face: bestCandidate.face };
}

module.exports = {
  decideDeckAction,
  decideDiceAction
};
