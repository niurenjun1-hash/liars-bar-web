// Web Audio API 零依赖酒馆合成音效引擎（微信 H5 友好）

class TavernAudio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('liars_muted') === '1';
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('liars_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  play(type) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (type) {
      case 'card':
        this._noiseBurst(ctx, now, 0.08, 1200, 0.18);
        break;
      case 'deal':
        for (let i = 0; i < 4; i++) {
          this._noiseBurst(ctx, now + i * 0.07, 0.06, 1500 + i * 120, 0.14);
        }
        break;
      case 'roll':
        for (let i = 0; i < 6; i++) {
          this._tone(ctx, now + i * 0.055, 0.04, 240 + Math.random() * 280, 'triangle', 0.14);
        }
        break;
      case 'bid':
        this._tone(ctx, now, 0.09, 320, 'triangle', 0.16);
        this._tone(ctx, now + 0.07, 0.12, 440, 'triangle', 0.14);
        break;
      case 'liar':
        // 低沉戏剧重音
        this._tone(ctx, now, 0.45, 95, 'sawtooth', 0.28, 45);
        this._tone(ctx, now + 0.05, 0.35, 190, 'square', 0.14, 80);
        this._noiseBurst(ctx, now, 0.18, 400, 0.25);
        break;
      case 'click':
        // 金属空枪咔哒声
        this._tone(ctx, now, 0.03, 1400, 'square', 0.22, 600);
        this._tone(ctx, now + 0.04, 0.035, 950, 'triangle', 0.18, 300);
        break;
      case 'gunshot':
        // 震撼实弹枪声
        this._noiseBurst(ctx, now, 0.48, 900, 0.55);
        this._tone(ctx, now, 0.32, 160, 'sawtooth', 0.45, 28);
        if (navigator.vibrate) navigator.vibrate([120, 40, 220]);
        break;
      case 'poison':
        // 喝毒药咕嘟声
        this._tone(ctx, now, 0.14, 260, 'sine', 0.18, 420);
        this._tone(ctx, now + 0.15, 0.16, 310, 'sine', 0.18, 520);
        this._tone(ctx, now + 0.32, 0.18, 280, 'sine', 0.16, 460);
        break;
      case 'death':
        this._tone(ctx, now, 0.6, 130, 'sawtooth', 0.3, 40);
        this._noiseBurst(ctx, now, 0.25, 350, 0.22);
        if (navigator.vibrate) navigator.vibrate([180, 60, 180]);
        break;
      case 'stare':
        this._tone(ctx, now, 0.35, 110, 'sine', 0.2, 85);
        break;
      case 'taunt':
        this._tone(ctx, now, 0.07, 520, 'sine', 0.12, 680);
        break;
      default:
        break;
    }
  }

  _tone(ctx, start, duration, freq, type = 'sine', gainVal = 0.2, endFreq = null) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(gainVal, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  _noiseBurst(ctx, start, duration, filterFreq, gainVal) {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(start);
    noise.stop(start + duration + 0.02);
  }
}

window.tavernAudio = new TavernAudio();
