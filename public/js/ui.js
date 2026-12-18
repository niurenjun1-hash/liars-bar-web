// 前端渲染辅助组件：卡牌、骰子、左轮弹巢 SVG、状态气泡

const DIE_GLYPHS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const CARD_SUITS = {
  A: { suit: '♠', red: false },
  K: { suit: '♥', red: true },
  Q: { suit: '♣', red: false },
  JOKER: { suit: '★', red: false }
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCharInfo(characters, charId) {
  return (characters || []).find((c) => c.id === charId) || {
    id: 'fox',
    name: '狡狐',
    avatar: '/assets/char-fox.jpg'
  };
}

/**
 * 渲染原版图 2 风格对手浮空状态（(0|6) 弹巢或毒药计数）
 */
function renderSurvivalIndicator(player, mode) {
  if (!player.alive) {
    return '<span style="color:#ff6b75;font-weight:900;">☠ OUT</span>';
  }
  if (mode === 'deck' && player.revolver) {
    const { chambers, firedCount } = player.revolver;
    return `
      <span class="mini-cyl-icon">
        <svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align:-3px;margin-right:3px;">
          <circle cx="12" cy="12" r="10" fill="#d8cbb0" stroke="#3b2816" stroke-width="1.5"/>
          <circle cx="12" cy="6.2" r="2.2" fill="#1e140e"/>
          <circle cx="17" cy="9.1" r="2.2" fill="#1e140e"/>
          <circle cx="17" cy="14.9" r="2.2" fill="#1e140e"/>
          <circle cx="12" cy="17.8" r="2.2" fill="#1e140e"/>
          <circle cx="7" cy="14.9" r="2.2" fill="#1e140e"/>
          <circle cx="7" cy="9.1" r="2.2" fill="#1e140e"/>
          <circle cx="12" cy="12" r="1.4" fill="#1e140e"/>
        </svg>
        (${firedCount}|${chambers})
      </span>
    `;
  }
  if (mode === 'dice') {
    const maxP = player.maxPoison || 2;
    const drunk = player.poisonDrunk || 0;
    return `🧪 (${drunk}|${maxP})`;
  }
  return '';
}

/**
 * 渲染右上角 Steam 原版同款 6 孔左轮弹巢徽章（带 ? 标记与已打空孔）
 */
function renderHudCylinderSVG(chambers = 6, firedCount = 0) {
  const cx = 40;
  const cy = 40;
  const rOrbit = 21;
  let holes = '';
  for (let i = 0; i < chambers; i++) {
    const a = (i * 2 * Math.PI) / chambers - Math.PI / 2;
    const x = cx + rOrbit * Math.cos(a);
    const y = cy + rOrbit * Math.sin(a);
    const isFired = i < firedCount;
    holes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.4" fill="${isFired ? '#130e0b' : '#2c291f'}" stroke="#d9c68d" stroke-width="1.5"/>`;
    if (!isFired) {
      holes += `<text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="900" fill="#f3dc98" font-family="Georgia,serif">?</text>`;
    } else {
      holes += `<text x="${x.toFixed(1)}" y="${(y + 3.2).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="900" fill="#705a48">✕</text>`;
    }
  }
  return `
    <svg viewBox="0 0 80 80" width="100%" height="100%">
      <circle cx="40" cy="40" r="36" fill="#22251d" stroke="#d9c68d" stroke-width="2.8"/>
      <circle cx="40" cy="40" r="5" fill="#130e0b" stroke="#d9c68d" stroke-width="1.4"/>
      ${holes}
    </svg>
  `;
}

/**
 * 渲染金属左轮手枪弹巢 SVG
 */
function renderRevolverSVG(chambers = 6, firedCount = 0, spinning = false) {
  const cx = 60;
  const cy = 60;
  const rOrbit = 31;
  const holeR = chambers >= 7 ? 9.5 : 11.5;
  let holes = '';

  for (let i = 0; i < chambers; i++) {
    const angle = (i * 2 * Math.PI) / chambers - Math.PI / 2;
    const x = cx + rOrbit * Math.cos(angle);
    const y = cy + rOrbit * Math.sin(angle);
    const isFired = i < firedCount;
    const fill = isFired ? '#140f0d' : '#574333';
    const stroke = isFired ? '#4a3a30' : '#d4a853';
    holes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${holeR}" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
    if (!isFired) {
      holes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(holeR * 0.42).toFixed(1)}" fill="#d4a853" opacity="0.65" />`;
    }
  }

  return `
    <svg class="revolver-cylinder ${spinning ? 'spinning' : ''}" viewBox="0 0 120 120">
      <defs>
        <radialGradient id="steelGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#6e655d"/>
          <stop offset="60%" stop-color="#2c2623"/>
          <stop offset="100%" stop-color="#14110f"/>
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="54" fill="url(#steelGrad)" stroke="#d4a853" stroke-width="3"/>
      <circle cx="60" cy="60" r="10" fill="#1a1411" stroke="#8a6a30" stroke-width="2"/>
      ${holes}
    </svg>
  `;
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function triggerFlash(type) {
  const fx = document.getElementById('fx-flash');
  fx.className = `fx-flash ${type}`;
  if (type === 'blood') {
    document.body.classList.add('screen-shake');
    setTimeout(() => document.body.classList.remove('screen-shake'), 450);
  }
  setTimeout(() => {
    fx.className = 'fx-flash';
  }, 460);
}

function showLiarOverlay(challengerName, accusedName, wasLying) {
  const overlay = document.getElementById('liar-overlay');
  const sub = document.getElementById('liar-sub');
  sub.textContent = `${challengerName} 指认 ${accusedName} 撒谎 — ${wasLying ? '抓个正着！' : '竟然是真话！'}`;
  overlay.classList.remove('hidden');
  document.body.classList.add('screen-shake');
  setTimeout(() => document.body.classList.remove('screen-shake'), 450);
  setTimeout(() => {
    overlay.classList.add('hidden');
  }, 1550);
}

window.TavernUI = {
  DIE_GLYPHS,
  CARD_SUITS,
  escapeHtml,
  getCharInfo,
  renderSurvivalIndicator,
  renderHudCylinderSVG,
  renderRevolverSVG,
  showToast,
  triggerFlash,
  showLiarOverlay
};
