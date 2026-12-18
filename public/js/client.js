// 前端主控制器：Socket.IO 联机、状态渲染、交互与微信重连

(() => {
  const {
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
  } = window.TavernUI;

  // 持久化玩家身份 ID（保证微信切屏重连不丢座位）
  let clientId = localStorage.getItem('liars_client_id');
  if (!clientId) {
    clientId = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    localStorage.setItem('liars_client_id', clientId);
  }

  const savedNick = localStorage.getItem('liars_nickname') || '';
  const inputNick = document.getElementById('input-nickname');
  const inputCode = document.getElementById('input-room-code');
  inputNick.value = savedNick;

  // 解析邀请链接 ?room=XXXX
  const urlParams = new URLSearchParams(window.location.search);
  const invitedRoom = (urlParams.get('room') || '').trim().toUpperCase().slice(0, 4);
  if (invitedRoom) {
    inputCode.value = invitedRoom;
  }

  const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800
  });

  let roomState = null;
  let currentRoomCode = null;
  let selectedCardIndices = new Set();
  let bidQty = 1;
  let bidFace = 2;
  let lastRoundKey = '';
  let lastPenaltyKey = '';
  let scene3d = null;
  let labelLoopStarted = false;

  let labelNodesCache = [];

  function ensureScene3D() {
    if (!scene3d && window.TavernScene3D) {
      const canvas = document.getElementById('tavern-3d-canvas');
      if (canvas) {
        scene3d = new window.TavernScene3D(canvas, (targetId) => {
          socket.emit('stare_at', { targetId });
        });
      }
    }
    if (!labelLoopStarted) {
      labelLoopStarted = true;
      let frameSkip = 0;
      const syncLabels = () => {
        // 每 2 帧更新一次 GPU transform（30Hz 足够人眼丝滑，且零 DOM Layout Reflow！）
        frameSkip = (frameSkip + 1) & 1;
        if (frameSkip === 0 && !document.hidden && scene3d && roomState && roomState.status === 'playing' && labelNodesCache.length > 0) {
          const anchors = scene3d.getOpponentScreenAnchors();
          const winW = window.innerWidth;
          const winH = window.innerHeight;
          for (let i = 0; i < labelNodesCache.length; i++) {
            const el = labelNodesCache[i];
            const a = anchors[el.dataset.oppId];
            if (a && a.visible) {
              const clampedX = Math.max(90, Math.min(winW - 90, a.x));
              const isSide = clampedX < 235 || clampedX > winW - 245;
              const minTop = isSide ? 156 : 114;
              const clampedY = Math.max(minTop, Math.min(winH - 200, a.y - 4));
              const rx = Math.round(clampedX);
              const ry = Math.round(clampedY);
              if (el._lx !== rx || el._ly !== ry) {
                el._lx = rx;
                el._ly = ry;
                el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
              }
              if (el._vis !== true) {
                el._vis = true;
                el.style.opacity = '1';
              }
            } else if (el._vis !== false) {
              el._vis = false;
              el.style.opacity = '0';
            }
          }
        }
        requestAnimationFrame(syncLabels);
      };
      requestAnimationFrame(syncLabels);
    }
  }

  window.addEventListener('tavern3d-ready', () => {
    if (roomState && roomState.status === 'playing') {
      ensureScene3D();
      if (scene3d) scene3d.syncState(roomState, clientId);
    }
  });

  // 解锁移动/微信音频
  document.addEventListener(
    'pointerdown',
    () => {
      window.tavernAudio.ensureContext();
    },
    { passive: true }
  );

  function updateMuteIcons() {
    const icon = window.tavernAudio.muted ? '🔇' : '🔊';
    document.getElementById('btn-sound-lobby').textContent = icon;
    document.getElementById('btn-sound-game').textContent = icon;
  }
  updateMuteIcons();

  function switchView(viewId) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
  }

  function getMe() {
    if (!roomState) return null;
    return roomState.players.find((p) => p.id === clientId) || null;
  }

  function isHost() {
    return roomState && roomState.hostId === clientId;
  }

  // ================= 首页操作 =================
  document.getElementById('btn-create-room').addEventListener('click', () => {
    const name = inputNick.value.trim() || '酒馆赌客';
    localStorage.setItem('liars_nickname', name);
    socket.emit('create_room', { name, clientId }, (res) => {
      if (res?.error) return showToast(res.error);
      currentRoomCode = res.code;
      history.replaceState(null, '', `?room=${res.code}`);
    });
  });

  document.getElementById('btn-join-room').addEventListener('click', () => {
    const code = inputCode.value.trim().toUpperCase();
    if (code.length < 4) return showToast('请输入 4 位房间号');
    const name = inputNick.value.trim() || '酒馆来客';
    localStorage.setItem('liars_nickname', name);
    socket.emit('join_room', { code, name, clientId }, (res) => {
      if (res?.error) return showToast(res.error);
      currentRoomCode = res.code;
      history.replaceState(null, '', `?room=${res.code}`);
    });
  });

  // 断线自动重连回房
  socket.on('connect', () => {
    if (currentRoomCode) {
      const name = localStorage.getItem('liars_nickname') || '酒馆赌客';
      socket.emit('join_room', { code: currentRoomCode, name, clientId }, (res) => {
        if (res?.reconnected) {
          showToast('已重新连回酒馆牌桌');
        }
      });
    }
  });

  // ================= 大厅操作 =================
  function copyInviteLink() {
    if (!roomState) return;
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomState.code}`;
    const shareText = `🥃 来《骗子酒馆》开黑！房间号：${roomState.code}\n点击链接直接入座：${inviteUrl}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() => showToast('已复制微信开黑邀请，快去粘贴到微信群！'))
        .catch(() => fallbackCopy(shareText));
    } else {
      fallbackCopy(shareText);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('已复制开黑邀请链接！');
    } catch {
      showToast('请手动分享当前网址与房间号');
    }
    ta.remove();
  }

  document.getElementById('btn-copy-invite').addEventListener('click', copyInviteLink);
  document.getElementById('btn-share-wechat').addEventListener('click', copyInviteLink);

  document.getElementById('btn-sound-lobby').addEventListener('click', () => {
    window.tavernAudio.toggleMute();
    updateMuteIcons();
  });
  document.getElementById('btn-sound-game').addEventListener('click', () => {
    window.tavernAudio.toggleMute();
    updateMuteIcons();
  });

  function leaveCurrentRoom() {
    socket.emit('leave_room');
    currentRoomCode = null;
    roomState = null;
    selectedCardIndices.clear();
    history.replaceState(null, '', window.location.pathname);
    document.getElementById('modal-penalty').classList.add('hidden');
    document.getElementById('modal-gameover').classList.add('hidden');
    switchView('view-home');
  }

  document.getElementById('btn-leave-lobby').addEventListener('click', leaveCurrentRoom);
  document.getElementById('btn-leave-game').addEventListener('click', () => {
    if (confirm('确定要离开当前牌桌吗？')) {
      leaveCurrentRoom();
    }
  });

  document.querySelectorAll('.mode-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isHost()) return showToast('只有房主可以切换玩法模式');
      socket.emit('update_rules', { mode: btn.dataset.mode });
    });
  });

  document.querySelectorAll('.rules-grid .step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isHost() || !roomState) return;
      const key = btn.dataset.rule;
      const delta = Number(btn.dataset.delta);
      const currentVal = Number(roomState.rules[key] || 0);
      socket.emit('update_rules', { [key]: currentVal + delta });
    });
  });

  document.getElementById('toggle-onesWild').addEventListener('click', () => {
    if (!isHost() || !roomState) return;
    socket.emit('update_rules', { onesWild: !roomState.rules.onesWild });
  });

  document.getElementById('btn-add-ai').addEventListener('click', () => {
    socket.emit('add_ai', {}, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  document.getElementById('btn-start-game').addEventListener('click', () => {
    socket.emit('start_game', {}, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  // ================= 骗子牌操作 =================
  document.getElementById('btn-deck-play').addEventListener('click', () => {
    if (selectedCardIndices.size === 0) return showToast('请先点击选择 1~3 张手牌');
    const indices = [...selectedCardIndices];
    socket.emit('deck_play', { cardIndices: indices }, (res) => {
      if (res?.error) return showToast(res.error);
      if (scene3d) scene3d.triggerCardThrow(clientId, indices.length);
      selectedCardIndices.clear();
    });
  });

  document.getElementById('btn-deck-liar').addEventListener('click', () => {
    socket.emit('deck_call_liar', {}, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  // ================= 骗子骰子操作 =================
  function clampAndSyncBidUI() {
    if (!roomState || !roomState.game || roomState.game.mode !== 'dice') return;
    const total = roomState.game.totalDiceInPlay || 10;
    const cur = roomState.game.currentBid;
    if (bidQty < 1) bidQty = 1;
    if (bidQty > total) bidQty = total;

    document.getElementById('bid-qty-val').textContent = String(bidQty);
    document.querySelectorAll('#bid-face-selector .face-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.face) === bidFace);
    });

    const isValid =
      !cur ||
      bidQty > cur.quantity ||
      (bidQty === cur.quantity && bidFace > cur.face);

    const me = getMe();
    const myTurn =
      roomState.game.phase === 'playing' &&
      roomState.game.turnPlayerId === clientId &&
      me?.alive;

    const btnBid = document.getElementById('btn-dice-bid');
    btnBid.disabled = !(myTurn && isValid);
    const lbl = btnBid.querySelector('.act-label');
    if (lbl) lbl.textContent = `叫 ${bidQty}个${bidFace}点`;
    else btnBid.textContent = `叫骰：${bidQty}个${bidFace}点`;
  }

  function autoSuggestNextBid() {
    if (!roomState || !roomState.game || roomState.game.mode !== 'dice') return;
    const cur = roomState.game.currentBid;
    const total = roomState.game.totalDiceInPlay || 10;
    if (!cur) {
      bidQty = Math.max(2, Math.floor(total / 5));
      bidFace = 3;
    } else if (cur.face < 6) {
      bidQty = cur.quantity;
      bidFace = cur.face + 1;
    } else {
      bidQty = Math.min(total, cur.quantity + 1);
      bidFace = 1;
    }
    clampAndSyncBidUI();
  }

  document.getElementById('btn-bid-qty-minus').addEventListener('click', () => {
    bidQty -= 1;
    clampAndSyncBidUI();
  });

  document.getElementById('btn-bid-qty-plus').addEventListener('click', () => {
    bidQty += 1;
    clampAndSyncBidUI();
  });

  document.querySelectorAll('#bid-face-selector .face-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      bidFace = Number(btn.dataset.face);
      clampAndSyncBidUI();
    });
  });

  document.getElementById('btn-dice-bid').addEventListener('click', () => {
    socket.emit('dice_bid', { quantity: bidQty, face: bidFace }, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  document.getElementById('btn-dice-liar').addEventListener('click', () => {
    socket.emit('dice_call_liar', {}, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  // ================= 嘲讽与帮助弹窗 =================
  const modalTaunt = document.getElementById('modal-taunt');
  document.getElementById('btn-open-taunt').addEventListener('click', () => {
    modalTaunt.classList.remove('hidden');
  });
  document.getElementById('btn-close-taunt').addEventListener('click', () => {
    modalTaunt.classList.add('hidden');
  });

  document.getElementById('btn-send-custom-taunt').addEventListener('click', () => {
    const input = document.getElementById('input-custom-taunt');
    const text = input.value.trim();
    if (!text) return;
    socket.emit('send_taunt', { text, emoji: '💬' });
    input.value = '';
    modalTaunt.classList.add('hidden');
  });

  const modalHelp = document.getElementById('modal-help');
  document.getElementById('btn-rules-help').addEventListener('click', () => {
    modalHelp.classList.remove('hidden');
  });
  document.getElementById('btn-close-help').addEventListener('click', () => {
    modalHelp.classList.add('hidden');
  });

  document.getElementById('btn-play-again').addEventListener('click', () => {
    socket.emit('start_game', {}, (res) => {
      if (res?.error) showToast(res.error);
    });
  });

  document.getElementById('btn-back-lobby').addEventListener('click', () => {
    socket.emit('return_lobby', {});
  });

  // ================= 渲染主逻辑 =================
  function renderLobby() {
    switchView('view-lobby');
    const host = isHost();
    const rules = roomState.rules;

    document.getElementById('lobby-room-code').textContent = roomState.code;
    document.getElementById('host-only-tip').textContent = host ? '你是房主，可自由定制规则' : '仅房主可调整';

    // 模式卡片
    document.getElementById('mode-deck-btn').classList.toggle('active', rules.mode === 'deck');
    document.getElementById('mode-dice-btn').classList.toggle('active', rules.mode === 'dice');
    document.getElementById('rules-deck').classList.toggle('hidden', rules.mode !== 'deck');
    document.getElementById('rules-dice').classList.toggle('hidden', rules.mode !== 'dice');

    // 规则数值
    document.getElementById('val-chambers').textContent = rules.chambers;
    document.getElementById('val-bullets').textContent = rules.bullets;
    document.getElementById('val-handSize').textContent = rules.handSize;
    document.getElementById('val-diceCount').textContent = rules.diceCount;
    document.getElementById('val-maxPoison').textContent = rules.maxPoison;

    const wildBtn = document.getElementById('toggle-onesWild');
    wildBtn.textContent = rules.onesWild ? '已开启' : '关闭';
    wildBtn.classList.toggle('on', rules.onesWild);

    document.querySelectorAll('.rules-grid .step-btn, #toggle-onesWild').forEach((el) => {
      el.disabled = !host;
    });

    // 角色选择
    const me = getMe();
    const charGrid = document.getElementById('character-grid');
    charGrid.innerHTML = roomState.characters
      .map((c) => {
        const owner = roomState.players.find((p) => p.characterId === c.id);
        const isMine = me && me.characterId === c.id;
        const isTaken = owner && !isMine;
        return `
          <div class="char-card ${isMine ? 'selected' : ''} ${isTaken ? 'taken' : ''}" data-char="${c.id}">
            <img src="${c.avatar}" alt="${escapeHtml(c.name)}" />
            <div class="char-name">${escapeHtml(c.name.split('·')[0])}</div>
            ${isTaken ? `<span class="char-taken-badge">已选</span>` : ''}
          </div>
        `;
      })
      .join('');

    charGrid.querySelectorAll('.char-card').forEach((card) => {
      card.addEventListener('click', () => {
        socket.emit('select_character', { characterId: card.dataset.char }, (res) => {
          if (res?.error) showToast(res.error);
        });
      });
    });

    // 玩家列表
    document.getElementById('lobby-player-count').textContent = roomState.players.length;
    document.getElementById('btn-add-ai').classList.toggle('hidden', !host || roomState.players.length >= 4);

    const listEl = document.getElementById('lobby-players');
    listEl.innerHTML = roomState.players
      .map((p) => {
        const ch = getCharInfo(roomState.characters, p.characterId);
        const kickBtn =
          host && p.id !== clientId
            ? `<button class="btn btn-sm btn-outline" data-kick="${p.id}">移除</button>`
            : '';
        return `
          <div class="lobby-player-row">
            <div class="lp-left">
              <img class="lp-avatar" src="${ch.avatar}" alt="" />
              <div>
                <div class="lp-name">
                  ${escapeHtml(p.name)}
                  ${p.isHost ? '<span class="host-crown">👑 房主</span>' : ''}
                  ${p.id === clientId ? '<span class="host-crown">(我)</span>' : ''}
                </div>
                <div class="lp-sub">${escapeHtml(ch.name)} · ${p.isAI ? 'AI 机器人' : p.connected ? '在线' : '重连中…'}</div>
              </div>
            </div>
            ${kickBtn}
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-kick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        socket.emit('remove_player', { targetId: btn.dataset.kick });
      });
    });

    // 开始游戏按钮
    const startBtn = document.getElementById('btn-start-game');
    startBtn.disabled = !host || roomState.players.length < 2;
    startBtn.textContent = host
      ? roomState.players.length < 2
        ? '需至少 2 人（可加 AI）'
        : '开始赌局'
      : '等待房主开局…';
  }

  function renderGame() {
    switchView('view-game');
    ensureScene3D();
    if (scene3d) {
      scene3d.syncState(roomState, clientId);
    }

    const game = roomState.game;
    const me = getMe();
    const isDeck = game.mode === 'deck';

    // 如果换了新的一轮，清空选牌并刷新建议叫骰
    const roundKey = `${game.mode}_${game.roundNumber}_${game.phase}`;
    if (roundKey !== lastRoundKey) {
      if (game.phase === 'playing') {
        selectedCardIndices.clear();
        if (!isDeck) autoSuggestNextBid();
      }
      lastRoundKey = roundKey;
    }

    // 顶部怀表与四角原版 HUD 同步
    document.getElementById('watch-round-num').textContent = `R${game.roundNumber}`;
    document.getElementById('game-mode-badge').textContent = isDeck ? "LIAR'S DECK" : "LIAR'S DICE";

    // 左上角：原版 ACE'S TABLE + 上家头像宣告
    const tableBannerEl = document.getElementById('table-title-banner');
    const claimAvatarEl = document.getElementById('claim-avatar');
    const claimPlayerEl = document.getElementById('claim-player');
    const claimSubEl = document.getElementById('claim-sub');
    const claimDetailEl = document.getElementById('claim-detail');

    const TABLE_NAMES = { A: "ACE'S TABLE", K: "KING'S TABLE", Q: "QUEEN'S TABLE" };
    const CARD_PLURAL = { A: 'ACES', K: 'KINGS', Q: 'QUEENS' };

    if (isDeck) {
      tableBannerEl.textContent = TABLE_NAMES[game.targetCard] || "LIAR'S TABLE";
      if (game.lastPlay) {
        const lp = roomState.players.find((p) => p.id === game.lastPlay.playerId);
        const lch = lp ? getCharInfo(roomState.characters, lp.characterId) : null;
        if (lch) claimAvatarEl.src = lch.avatar;
        claimPlayerEl.textContent = game.lastPlay.playerName;
        claimSubEl.textContent = 'CLAIMS';
        claimDetailEl.textContent = `${game.lastPlay.count} x ${CARD_PLURAL[game.targetCard] || game.targetCard}`;
      } else {
        const turnP = roomState.players.find((p) => p.id === game.turnPlayerId);
        const tch = turnP ? getCharInfo(roomState.characters, turnP.characterId) : null;
        if (tch) claimAvatarEl.src = tch.avatar;
        claimPlayerEl.textContent = turnP ? turnP.name : '先手回合';
        claimSubEl.textContent = 'NEW ROUND';
        claimDetailEl.textContent = `目标牌：${game.targetCard}`;
      }
    } else {
      tableBannerEl.textContent = "LIAR'S DICE";
      if (game.currentBid) {
        const bp = roomState.players.find((p) => p.id === game.currentBid.playerId);
        const bch = bp ? getCharInfo(roomState.characters, bp.characterId) : null;
        if (bch) claimAvatarEl.src = bch.avatar;
        claimPlayerEl.textContent = game.currentBid.playerName;
        claimSubEl.textContent = 'BIDS';
        claimDetailEl.textContent = `${game.currentBid.quantity} x ${DIE_GLYPHS[game.currentBid.face]} (${game.currentBid.face}点)`;
      } else {
        const turnP = roomState.players.find((p) => p.id === game.turnPlayerId);
        claimPlayerEl.textContent = turnP ? turnP.name : '摇骰完成';
        claimSubEl.textContent = 'NEW ROUND';
        claimDetailEl.textContent = `共 ${game.totalDiceInPlay} 颗骰子`;
      }
    }

    // 渲染对手头顶浮空无框白字（原版图 2 风格）
    const opponents = roomState.players.filter((p) => p.id !== clientId);
    const labelLayer = document.getElementById('opponents-3d-labels');
    labelLayer.innerHTML = opponents
      .map((p) => {
        const isTurn = game.phase === 'playing' && game.turnPlayerId === p.id;
        return `
          <div class="opp-3d-tag ${isTurn ? 'active-turn' : ''} ${!p.alive ? 'dead' : ''}" data-opp-id="${p.id}">
            <div class="opp-3d-name">${escapeHtml(p.name)}</div>
            <div class="opp-3d-meta">
              ${renderSurvivalIndicator(p, game.mode)}
            </div>
          </div>
        `;
      })
      .join('');

    labelNodesCache = Array.from(labelLayer.querySelectorAll('.opp-3d-tag'));
    labelNodesCache.forEach((tag) => {
      tag.addEventListener('click', () => {
        socket.emit('stare_at', { targetId: tag.dataset.oppId });
      });
    });

    // 切换骗子牌 / 骗子骰子动作按钮与操作区
    document.getElementById('controls-deck').classList.toggle('hidden', !isDeck);
    document.getElementById('controls-dice').classList.toggle('hidden', isDeck);
    document.getElementById('actions-deck').classList.toggle('hidden', !isDeck);
    document.getElementById('actions-dice').classList.toggle('hidden', isDeck);

    if (!isDeck) {
      document.getElementById('dice-total-count').textContent = game.totalDiceInPlay;
      document.getElementById('dice-wild-badge').classList.toggle('hidden', !roomState.rules.onesWild);
      const bidBox = document.getElementById('dice-current-bid');
      if (game.currentBid) {
        bidBox.innerHTML = `当前：<strong style="color:#f6d88b">${game.currentBid.quantity} 个 ${DIE_GLYPHS[game.currentBid.face]}(${game.currentBid.face}点)</strong>`;
      } else {
        bidBox.textContent = '等待先手叫骰…';
      }
    }

    // 实时播报条
    const latestLog = roomState.logs[roomState.logs.length - 1];
    if (latestLog) {
      document.getElementById('game-ticker').textContent = latestLog.text;
    }

    // 右上角我的回合状态 + 6 孔弹巢徽章 + 底部无框手牌
    if (me) {
      const myTurn = game.phase === 'playing' && game.turnPlayerId === clientId && me.alive;
      const turnTextEl = document.getElementById('my-turn-pill');
      turnTextEl.classList.remove('hidden');
      turnTextEl.classList.toggle('my-turn', myTurn);
      turnTextEl.textContent = !me.alive ? '已出局 · 观战' : myTurn ? 'Your Turn!' : '等待对手…';

      const cylWrap = document.getElementById('my-hud-cylinder');
      if (isDeck && me.revolver) {
        cylWrap.innerHTML = renderHudCylinderSVG(me.revolver.chambers, me.revolver.firedCount);
      } else {
        const drunk = me.poisonDrunk || 0;
        const maxP = me.maxPoison || 2;
        cylWrap.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;font-size:26px;">🧪<span style="font-size:12px;color:#82f5a0;font-weight:900;">${drunk}/${maxP}</span></div>`;
      }

      if (isDeck) {
        renderMyHand(me, game, myTurn);
      } else {
        renderMyDice(me, game, myTurn);
      }
    }

    // 快捷嘲讽网格（只渲染一次）
    const tauntGrid = document.getElementById('taunt-grid');
    if (tauntGrid.children.length === 0 && roomState.quickTaunts) {
      tauntGrid.innerHTML = roomState.quickTaunts
        .map(
          (t) =>
            `<button class="taunt-btn" data-text="${escapeHtml(t.text)}" data-emoji="${escapeHtml(t.emoji)}">${t.emoji} ${escapeHtml(t.text)}</button>`
        )
        .join('');
      tauntGrid.querySelectorAll('.taunt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          socket.emit('send_taunt', { text: btn.dataset.text, emoji: btn.dataset.emoji });
          modalTaunt.classList.add('hidden');
        });
      });
    }

    // 惩罚弹窗 / 结算弹窗
    renderModals(game);
  }

  function renderMyHand(me, game, myTurn) {
    const handEl = document.getElementById('my-hand');
    if (!me.alive) {
      handEl.innerHTML = '<div style="color:#ff8088;padding-top:26px;">你已倒在酒馆牌桌上，正在观战…</div>';
    } else if (!me.hand || me.hand.length === 0) {
      handEl.innerHTML = '<div style="color:#a6957e;padding-top:26px;">你的手牌已全部打出，等待本轮结算…</div>';
    } else {
      const FULL_NAMES = { A: 'Ace', K: 'King', Q: 'Queen', JOKER: 'Joker' };
      const mid = (me.hand.length - 1) / 2;
      handEl.innerHTML = me.hand
        .map((card, idx) => {
          const meta = CARD_SUITS[card] || { suit: '♠', red: false };
          const isTarget = card === game.targetCard || card === 'JOKER';
          const isSelected = selectedCardIndices.has(idx);
          const offset = idx - mid;
          const fanAngle = (offset * 9.5).toFixed(1);
          const fanDrop = (Math.abs(offset) * 7.5).toFixed(1);
          return `
            <div class="playing-card ${meta.red ? 'red' : ''} ${card === 'JOKER' ? 'joker' : ''} ${isTarget ? 'is-target' : ''} ${isSelected ? 'selected' : ''}" style="--fan-angle:${fanAngle}deg;--fan-drop:${fanDrop}px;" data-card-idx="${idx}">
              <span class="card-vert-label">${FULL_NAMES[card] || card}</span>
              <span class="card-center">${card === 'JOKER' ? '🃏' : card}</span>
              <span class="card-suit">${meta.suit}</span>
            </div>
          `;
        })
        .join('');

      handEl.querySelectorAll('.playing-card').forEach((el) => {
        el.addEventListener('click', () => {
          if (!myTurn || game.mustChallenge) return;
          const idx = Number(el.dataset.cardIdx);
          if (selectedCardIndices.has(idx)) {
            selectedCardIndices.delete(idx);
          } else {
            if (selectedCardIndices.size >= 3) {
              return showToast('单次最多扣 3 张牌');
            }
            selectedCardIndices.add(idx);
          }
          renderMyHand(me, game, myTurn);
        });
      });
    }

    const btnPlay = document.getElementById('btn-deck-play');
    const btnLiar = document.getElementById('btn-deck-liar');

    btnPlay.disabled = !myTurn || game.mustChallenge || selectedCardIndices.size === 0;
    const playLbl = btnPlay.querySelector('.act-label');
    const playText = game.mustChallenge
      ? '必须质疑！'
      : selectedCardIndices.size > 0
      ? `甩出 ${selectedCardIndices.size} 张「${game.targetCard}」`
      : '点下方选牌';
    if (playLbl) playLbl.textContent = playText;
    else btnPlay.textContent = playText;

    btnLiar.disabled = !myTurn || !game.lastPlay;
  }

  // 支持 Steam 原版同款桌面快捷键（E 出牌/叫骰，X 喊 LIAR!，Enter 发言）
  window.addEventListener('keydown', (e) => {
    if (!roomState || roomState.status !== 'playing') return;
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'e') {
      const btn = roomState.game?.mode === 'deck'
        ? document.getElementById('btn-deck-play')
        : document.getElementById('btn-dice-bid');
      if (btn && !btn.disabled) btn.click();
    } else if (k === 'x') {
      const btn = roomState.game?.mode === 'deck'
        ? document.getElementById('btn-deck-liar')
        : document.getElementById('btn-dice-liar');
      if (btn && !btn.disabled) btn.click();
    } else if (k === 'enter') {
      document.getElementById('modal-taunt').classList.remove('hidden');
    }
  });

  function renderMyDice(me, game, myTurn) {
    const tray = document.getElementById('my-dice-tray');
    if (!me.alive) {
      tray.innerHTML = '<div style="color:#ff8088;">你已毒发身亡，正在观战…</div>';
    } else {
      tray.innerHTML = (me.dice || [])
        .map((d) => `<div class="die-cube face-${d}">${DIE_GLYPHS[d]}</div>`)
        .join('');
    }

    document.getElementById('btn-dice-liar').disabled = !myTurn || !game.currentBid;
    clampAndSyncBidUI();
  }

  function renderModals(game) {
    const modalPenalty = document.getElementById('modal-penalty');
    const modalOver = document.getElementById('modal-gameover');

    // 游戏结束
    if (game.phase === 'finished') {
      modalPenalty.classList.add('hidden');
      modalOver.classList.remove('hidden');
      const winner = roomState.players.find((p) => p.id === game.winnerId);
      const ch = winner ? getCharInfo(roomState.characters, winner.characterId) : null;
      document.getElementById('winner-showcase').innerHTML = winner
        ? `
          <img src="${ch.avatar}" alt="" />
          <h3>${escapeHtml(winner.name)}</h3>
        `
        : '<h3>无人幸存</h3>';

      const host = isHost();
      document.getElementById('btn-play-again').classList.toggle('hidden', !host);
      document.getElementById('btn-back-lobby').classList.toggle('hidden', !host);
      return;
    }

    modalOver.classList.add('hidden');

    // 惩罚演出弹窗（roulette / shot_result / poison / poison_result）
    const inPenalty = ['roulette', 'shot_result', 'poison', 'poison_result'].includes(game.phase);
    if (!inPenalty || !game.pendingPenalty) {
      modalPenalty.classList.add('hidden');
      lastPenaltyKey = '';
      return;
    }

    modalPenalty.classList.remove('hidden');
    const p = game.pendingPenalty;
    const victim = roomState.players.find((pl) => pl.id === p.victimId);
    const isVictimMe = p.victimId === clientId;
    const headerEl = document.getElementById('penalty-header');
    const evidenceEl = document.getElementById('penalty-evidence');
    const stageEl = document.getElementById('penalty-stage');
    const actionEl = document.getElementById('penalty-action-area');

    if (game.mode === 'deck') {
      headerEl.innerHTML = `
        <h3>${p.wasLying ? '抓到骗子！' : '冤枉好人！'}</h3>
        <p>${escapeHtml(victim?.name || '')} 必须拿起左轮手枪扣动扳机…</p>
      `;

      evidenceEl.innerHTML = `
        <div style="font-size:12px;color:#a6957e;">目标牌：【${p.targetCard}】 · 掀开的暗牌：</div>
        <div class="revealed-cards-row">
          ${p.revealedCards
            .map((c) => {
              const isFake = c !== p.targetCard && c !== 'JOKER';
              return `<div class="revealed-card-sm ${isFake ? 'fake' : ''} ${c === 'JOKER' ? 'joker' : ''}">${c}</div>`;
            })
            .join('')}
        </div>
      `;

      const chambers = victim?.revolver?.chambers || 6;
      const firedCount = victim?.revolver?.firedCount || 0;

      if (game.phase === 'roulette') {
        stageEl.innerHTML = renderRevolverSVG(chambers, firedCount, true);
        if (isVictimMe) {
          actionEl.innerHTML = `<button id="btn-pull-trigger" class="btn btn-crimson btn-lg" style="width:100%">🔫 扣动扳机（${firedCount + 1}/${chambers}）</button>`;
          document.getElementById('btn-pull-trigger').addEventListener('click', (e) => {
            e.target.disabled = true;
            socket.emit('deck_pull_trigger', {});
          });
        } else {
          actionEl.innerHTML = `<div style="color:#d4a853;font-size:14px;">等待 ${escapeHtml(victim?.name || '')} 扣动扳机…</div>`;
        }
      } else if (game.phase === 'shot_result' && game.lastShotResult) {
        const sr = game.lastShotResult;
        stageEl.innerHTML = renderRevolverSVG(sr.chambers, sr.firedCount, false);
        actionEl.innerHTML = sr.survived
          ? `<div class="shot-outcome survived">咔哒！空枪！${escapeHtml(sr.victimName)} 惊险生还！</div>`
          : `<div class="shot-outcome dead">砰！！实弹击发，${escapeHtml(sr.victimName)} 已出局！</div>`;
      }
    } else {
      // 骗子骰子惩罚
      headerEl.innerHTML = `
        <h3>${p.wasLying ? '吹牛被抓！' : '质疑失败！'}</h3>
        <p>叫骰 ${p.bid.quantity} 个 ${p.bid.face} 点 · 全场实际共 <strong style="color:#f6d88b">${p.actualCount}</strong> 个</p>
      `;

      evidenceEl.innerHTML = `
        <div class="all-dice-list">
          ${p.allDice
            .map(
              (row) => `
              <div class="dice-reveal-row">
                <span>${escapeHtml(row.playerName)}</span>
                <div class="dice-reveal-cubes">
                  ${row.dice
                    .map(
                      (d, i) =>
                        `<span class="die-mini ${row.matchedIndices.includes(i) ? 'matched' : ''}">${DIE_GLYPHS[d]}</span>`
                    )
                    .join('')}
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      `;

      if (game.phase === 'poison') {
        stageEl.innerHTML = `<div class="poison-vial">🧪</div>`;
        if (isVictimMe) {
          actionEl.innerHTML = `<button id="btn-drink-poison" class="btn btn-poison btn-lg" style="width:100%">🧪 仰头喝下毒药</button>`;
          document.getElementById('btn-drink-poison').addEventListener('click', (e) => {
            e.target.disabled = true;
            socket.emit('dice_drink_poison', {});
          });
        } else {
          actionEl.innerHTML = `<div style="color:#46df70;font-size:14px;">等待 ${escapeHtml(victim?.name || '')} 喝下毒药…</div>`;
        }
      } else if (game.phase === 'poison_result' && game.lastPoisonResult) {
        const pr = game.lastPoisonResult;
        stageEl.innerHTML = `<div class="poison-vial">${pr.survived ? '🤢' : '☠️'}</div>`;
        actionEl.innerHTML = pr.survived
          ? `<div class="shot-outcome survived">${escapeHtml(pr.victimName)} 喝下第 ${pr.poisonDrunk}/${pr.maxPoison} 瓶毒药，撑住了！</div>`
          : `<div class="shot-outcome dead">${escapeHtml(pr.victimName)} 毒发倒地出局！</div>`;
      }
    }

    const pKey = `${game.phase}_${game.roundNumber}`;
    if (pKey !== lastPenaltyKey) {
      if (game.phase === 'shot_result' && game.lastShotResult && !game.lastShotResult.survived) {
        triggerFlash('blood');
      } else if (game.phase === 'poison_result') {
        triggerFlash('poison');
      }
      lastPenaltyKey = pKey;
    }
  }

  // ================= Socket 事件监听 =================
  socket.on('room_state', (state) => {
    roomState = state;
    currentRoomCode = state.code;
    if (state.status === 'lobby') {
      document.getElementById('modal-penalty').classList.add('hidden');
      document.getElementById('modal-gameover').classList.add('hidden');
      renderLobby();
    } else {
      renderGame();
    }
  });

  socket.on('sfx', ({ type }) => {
    window.tavernAudio.play(type);
    if (type === 'gunshot' && scene3d) {
      scene3d.triggerGunshotFlash();
    }
  });

  socket.on('liar_banner', ({ challengerName, accusedName, wasLying }) => {
    showLiarOverlay(challengerName, accusedName, wasLying);
  });

  socket.on('player_taunt', ({ playerId, playerName, text, emoji }) => {
    window.tavernAudio.play('taunt');
    const seat = document.querySelector(`.opp-3d-tag[data-opp-id="${playerId}"]`);
    if (seat) {
      const old = seat.querySelector('.taunt-bubble');
      if (old) old.remove();
      const bubble = document.createElement('div');
      bubble.className = 'taunt-bubble';
      bubble.textContent = `${emoji} ${text}`;
      seat.appendChild(bubble);
      setTimeout(() => bubble.remove(), 3000);
    } else {
      showToast(`${emoji} ${playerName}：${text}`);
    }
  });

  socket.on('player_stare', ({ fromId, fromName, targetId, targetName }) => {
    window.tavernAudio.play('stare');
    if (scene3d) {
      scene3d.triggerStare(fromId, targetId);
    }
    const banner = document.getElementById('stare-banner');
    banner.textContent = `👀 ${fromName} 正在死死盯着 ${targetName}！`;
    banner.classList.remove('hidden');
    setTimeout(() => banner.classList.add('hidden'), 2400);

    if (targetId === clientId) {
      document.body.classList.add('screen-shake');
      setTimeout(() => document.body.classList.remove('screen-shake'), 450);
    }
  });

  socket.on('kicked', ({ reason }) => {
    showToast(reason || '你已离开房间');
    leaveCurrentRoom();
  });
})();
