// 第一人称电影级 3D 骗子酒馆渲染引擎（Three.js）
// 特性：高精度透明 UE5 质感曲面立体动物角色 + 3D 立体握牌双臂与牌扇 + 发光酒架/壁灯/霓虹酒馆实景
//       + 威士忌冰杯/冒烟烟灰缸/精修金属左轮/飞牌抛物线/鬼畜歪头盯人/死亡趴桌动画

import * as THREE from '/vendor/three/three.module.js';
import { buildSculptedAnimalCharacter } from './character3d.js';

function createCardBackTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 224;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 160, 224);
  grad.addColorStop(0, '#6b141c');
  grad.addColorStop(1, '#2b060a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 224);

  ctx.strokeStyle = '#e5bd6c';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 144, 208);

  ctx.strokeStyle = 'rgba(229,189,108,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 124, 188);

  // 菱形暗纹
  ctx.strokeStyle = 'rgba(229,189,108,0.22)';
  ctx.beginPath();
  ctx.moveTo(80, 34);
  ctx.lineTo(126, 112);
  ctx.lineTo(80, 190);
  ctx.lineTo(34, 112);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#e5bd6c';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚜', 80, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTargetPlaqueTexture(cardLabel = 'A') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 330;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 330);
  grad.addColorStop(0, '#faf0da');
  grad.addColorStop(1, '#d9c095');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 330);

  ctx.strokeStyle = '#8b6528';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 310);
  ctx.strokeStyle = 'rgba(139,101,40,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 216, 290);

  const isRed = cardLabel === 'K';
  ctx.fillStyle = isRed ? '#a11b23' : '#1b130f';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('TARGET CARD', 128, 54);

  ctx.font = '900 144px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardLabel, 128, 178);

  const suit = cardLabel === 'A' ? '♠' : cardLabel === 'K' ? '♥' : '♣';
  ctx.font = '48px Georgia, serif';
  ctx.fillText(suit, 128, 274);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeonSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 160);

  // 复古暗木底板
  ctx.fillStyle = 'rgba(20, 10, 8, 0.85)';
  ctx.strokeStyle = '#b84232';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 488, 136);
  ctx.fillRect(14, 14, 484, 132);

  // 霓虹发光字
  ctx.shadowColor = '#ff4b3e';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffbe82';
  ctx.font = '900 62px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("LIAR'S BAR", 256, 74);

  ctx.shadowBlur = 10;
  ctx.fillStyle = '#d4a853';
  ctx.font = '600 20px Georgia, serif';
  ctx.fillText('— EST. 1928 · UNDERGROUND PUB —', 256, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTableFeltTexture() {
  // 1:1 复刻 Steam 原版做旧裂纹橡木圆桌（暖棕古木 + 磨损擦痕 + 淡白圆环）
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#854e28');
  grad.addColorStop(0.55, '#592e15');
  grad.addColorStop(0.88, '#36190a');
  grad.addColorStop(1, '#1f0d05');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 木板拼接缝与做旧木纹刮痕
  ctx.strokeStyle = 'rgba(20, 9, 4, 0.42)';
  ctx.lineWidth = 2;
  for (let y = 40; y < 512; y += 54) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    ctx.strokeStyle = Math.random() > 0.5 ? 'rgba(255, 210, 150, 0.06)' : 'rgba(15, 6, 2, 0.14)';
    ctx.lineWidth = 1 + Math.random() * 1.4;
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 25 + Math.random() * 65, y + (Math.random() - 0.5) * 6);
    ctx.stroke();
  }

  // 原版图 2 同款桌心淡白旧圆环
  ctx.strokeStyle = 'rgba(245, 232, 208, 0.34)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodPlankTexture() {
  // 1:1 复刻 Steam 原版图 2 暗红酒馆复古砖墙！
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#140907';
  ctx.fillRect(0, 0, 256, 256);

  const brickH = 22;
  const brickW = 54;
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * (brickW / 2);
    for (let col = -1; col < 6; col++) {
      const r = 46 + Math.floor(Math.random() * 24);
      const g = 18 + Math.floor(Math.random() * 10);
      const b = 14 + Math.floor(Math.random() * 8);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(col * brickW + offset + 2, row * brickH + 2, brickW - 4, brickH - 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 精修版 3D 金属左轮手枪（含枪管、准星、击锤、扳机护圈、六孔弹巢、红木握把）
 */
function buildDetailedRevolver() {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c5856, metalness: 0.9, roughness: 0.24 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x262423, metalness: 0.85, roughness: 0.35 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, metalness: 0.88, roughness: 0.22 });
  const gripWood = new THREE.MeshStandardMaterial({ color: 0x5c2b16, roughness: 0.58 });

  // 枪管 + 下方退弹杆
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.025, 0.36, 14), steelMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.19, 0.072, 0);
  barrel.castShadow = true;
  g.add(barrel);

  const underRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.25, 10), darkSteel);
  underRod.rotation.z = Math.PI / 2;
  underRod.position.set(0.15, 0.044, 0);
  g.add(underRod);

  // 枪口准星
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.008), brassMat);
  sight.position.set(0.35, 0.095, 0);
  g.add(sight);

  // 枪身框架
  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.044), steelMat);
  topStrap.position.set(0.01, 0.094, 0);
  g.add(topStrap);

  const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.052, 0.046), darkSteel);
  lowerFrame.position.set(0, 0.015, 0);
  lowerFrame.castShadow = true;
  g.add(lowerFrame);

  // 击锤
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.014), brassMat);
  hammer.position.set(-0.08, 0.085, 0);
  hammer.rotation.z = 0.45;
  g.add(hammer);

  // 扳机护圈与扳机
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 16), darkSteel);
  guard.position.set(0.02, -0.022, 0);
  g.add(guard);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.008), brassMat);
  trigger.position.set(0.015, -0.015, 0);
  trigger.rotation.z = -0.35;
  g.add(trigger);

  // 精致转轮弹巢（带 6 颗黄铜弹底视觉细节）
  const cylGroup = new THREE.Group();
  cylGroup.position.set(0.01, 0.056, 0);
  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.088, 16), steelMat);
  cylinder.rotation.z = Math.PI / 2;
  cylinder.castShadow = true;
  cylGroup.add(cylinder);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.092, 8), brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(0, Math.cos(a) * 0.026, Math.sin(a) * 0.026);
    cylGroup.add(cap);
  }
  g.add(cylGroup);
  g.userData.cylinder = cylGroup;

  // 弧形红木握把 + 黄铜铆钉
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.175, 0.046), gripWood);
  grip.position.set(-0.095, -0.052, 0);
  grip.rotation.z = -0.38;
  grip.castShadow = true;
  g.add(grip);

  const gripPin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8), brassMat);
  gripPin.rotation.x = Math.PI / 2;
  gripPin.position.set(-0.095, -0.05, 0);
  g.add(gripPin);

  return g;
}

/**
 * 3D 威士忌酒杯（带琥珀酒液与冰块）
 */
function buildWhiskeyGlass() {
  const g = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe6eff5,
    transparent: true,
    opacity: 0.34,
    roughness: 0.1,
    metalness: 0.15
  });
  const liquidMat = new THREE.MeshStandardMaterial({
    color: 0xc96c18,
    emissive: 0x5c2704,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.85,
    roughness: 0.15
  });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15
  });

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.115, 16, 1, true), glassMat);
  cup.position.y = 0.058;
  g.add(cup);

  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 16), glassMat);
  bottom.position.y = 0.009;
  g.add(bottom);

  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.058, 14), liquidMat);
  liquid.position.y = 0.045;
  g.add(liquid);

  const ice = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.032), iceMat);
  ice.position.set(0.008, 0.064, -0.005);
  ice.rotation.set(0.3, 0.5, 0.25);
  g.add(ice);

  return g;
}

/**
 * 3D 烟灰缸与燃着的雪茄（带青烟粒子用坐标）
 */
function buildAshtrayWithCigar() {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x8c6d36, metalness: 0.8, roughness: 0.35 });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.024, 16), brassMat);
  dish.position.y = 0.012;
  g.add(dish);

  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.062, 0.026, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a1513, roughness: 0.9 })
  );
  inner.position.y = 0.014;
  g.add(inner);

  const cigar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.012, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: 0x4d2b18, roughness: 0.8 })
  );
  cigar.rotation.z = Math.PI / 2 - 0.18;
  cigar.rotation.y = 0.45;
  cigar.position.set(0.02, 0.034, 0);
  g.add(cigar);

  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff551a })
  );
  ember.position.set(-0.04, 0.024, 0.028);
  g.add(ember);

  return g;
}

// （角色实体构建已独立至 character3d.js：buildSculptedAnimalCharacter）

class TavernScene3D {
  constructor(canvas, onClickOpponent) {
    this.canvas = canvas;
    this.onClickOpponent = onClickOpponent;
    this.textureLoader = new THREE.TextureLoader();
    this.seats = new Map();
    this.flyingCards = [];
    this.pileMeshes = [];
    this.smokeParticles = [];
    this.currentMode = 'deck';
    this.currentTargetCard = '';
    this.lastPileCount = 0;

    this.targetYaw = 0;
    this.currentYaw = 0;
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragMoved = false;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();

    this._initRenderer();
    this._initEnvironment();
    this._bindInteractions();
    this._animate();
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d0806);
    this.scene.fog = new THREE.FogExp2(0x0d0806, 0.088);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const isPortrait = h > w;

    this.camera = new THREE.PerspectiveCamera(isPortrait ? 64 : 52, w / h, 0.1, 30);
    // 1:1 原版第一人称广角俯视镜头：整张大圆木桌从画面底部铺满至对面三位对手！
    this.camera.position.set(0, 1.72, 2.02);
    this.camera.lookAt(0, 0.96, -0.35);

    this.isMobile = /Mobi|Android|iPhone|iPad|MicroMessenger/i.test(navigator.userAgent) || window.innerWidth < 768;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.2 : 1.5));
    // 移动端关闭昂贵的实时阴影贴图（手机微信帧率直接提升 2~3 倍！），桌面端使用轻量阴影
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.cardBackTex = createCardBackTexture();
    this.cardBackMat = new THREE.MeshStandardMaterial({
      map: this.cardBackTex,
      roughness: 0.42
    });
    this.cardEdgeMat = new THREE.MeshStandardMaterial({ color: 0xf0e4ca, roughness: 0.55 });
    this.cardGeo = new THREE.BoxGeometry(0.148, 0.215, 0.005);

    window.addEventListener('resize', () => this._onResize());
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isPortrait = h > w;
    this.camera.fov = isPortrait ? 60 : 48;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _initEnvironment() {
    // 高性能 Steam 原版暖棕电影级酒馆三点光（消除桌面发蓝紫塑料感！）
    const hemi = new THREE.HemisphereLight(0xffcf94, 0x241008, 1.18);
    this.scene.add(hemi);

    // 伦勃朗高位偏侧暖主光（精准在角色眉骨、鼻吻、皮衣与原木桌上打出锐利立体明暗）
    const keyDir = new THREE.DirectionalLight(0xffb460, 2.25);
    keyDir.position.set(1.4, 3.4, 2.6);
    this.scene.add(keyDir);

    // 暗暖琥珀轮廓背光（替代之前的冷蓝光，让酒馆呈现纯正 Steam 暖棕暗黑电影色调！）
    const rimLight = new THREE.DirectionalLight(0xc97b42, 0.85);
    rimLight.position.set(-3.0, 2.8, -3.5);
    this.scene.add(rimLight);

    // 可见的复古摇晃铁艺吊灯 + 半透明体积光锥
    this.lampGroup = new THREE.Group();
    this.lampGroup.position.set(0, 3.15, -0.05);
    this.scene.add(this.lampGroup);

    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.88, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a1310 })
    );
    cord.position.set(0, -0.44, 0);
    this.lampGroup.add(cord);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.44, 0.24, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x261c17,
        metalness: 0.72,
        roughness: 0.35,
        side: THREE.DoubleSide
      })
    );
    shade.position.set(0, -0.88, 0);
    this.lampGroup.add(shade);

    const shadeRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.44, 0.014, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xd4a853, metalness: 0.85, roughness: 0.25 })
    );
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.set(0, -1.0, 0);
    this.lampGroup.add(shadeRim);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe0a3 })
    );
    bulb.position.set(0, -0.96, 0);
    this.lampGroup.add(bulb);

    // （移除生硬的三角形灰白圆锥光柱，让吊灯自然聚光照亮原木牌桌，彻底还原 Steam 干净通透的暗黑酒馆画面！）

    this.mainSpot = new THREE.SpotLight(0xffba6b, 24, 14, Math.PI / 2.2, 0.65, 1.15);
    this.mainSpot.position.set(0, -0.96, 0);
    this.mainSpot.target.position.set(0, 0.85, 0);
    this.mainSpot.castShadow = !this.isMobile;
    if (!this.isMobile) {
      this.mainSpot.shadow.mapSize.width = 512;
      this.mainSpot.shadow.mapSize.height = 512;
      this.mainSpot.shadow.bias = -0.0005;
    }
    this.lampGroup.add(this.mainSpot);
    this.lampGroup.add(this.mainSpot.target);

    // （主聚光已提供足够桌面暖橙光，省去多余 PointLight 保证全平台 WebGL 稳定）

    // ===== 丰富酒馆室内背景（木墙、发光酒架与酒瓶、壁灯、LIAR'S BAR 霓虹招牌） =====
    const woodWallMat = new THREE.MeshStandardMaterial({
      map: createWoodPlankTexture(),
      roughness: 0.88
    });

    // 地板与后/左/右木墙
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: 0x160e0a, roughness: 0.92 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.5), woodWallMat);
    backWall.position.set(0, 2.8, -4.4);
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.5), woodWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-5.2, 2.8, -0.5);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.5), woodWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(5.2, 2.8, -0.5);
    this.scene.add(rightWall);

    // 原版图 2 风格：一条横贯暗红砖墙的暖橙细长霓虹灯管 + 红光小壁灯（简洁深邃不杂乱）
    const neonBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 2.6, 10),
      new THREE.MeshBasicMaterial({ color: 0xff8040 })
    );
    neonBar.rotation.z = Math.PI / 2;
    neonBar.position.set(0, 2.28, -4.22);
    this.scene.add(neonBar);

    const signGlow = new THREE.PointLight(0xff5226, 3.6, 7.5);
    signGlow.position.set(0, 2.24, -3.5);
    this.scene.add(signGlow);

    // 两侧暗红砖柱与复古红光壁灯
    const pillarMat = new THREE.MeshStandardMaterial({ map: createWoodPlankTexture(), roughness: 0.9 });
    [-2.75, 2.75].forEach((sx) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.5, 0.65), pillarMat);
      pillar.position.set(sx, 2.6, -3.95);
      this.scene.add(pillar);

      const sconceGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.15, 10),
        new THREE.MeshBasicMaterial({ color: 0xff4c29 })
      );
      sconceGlass.position.set(sx * 0.72, 2.35, -4.22);
      this.scene.add(sconceGlass);
    });

    // ===== 中央红绒圆木赌桌 + 精美道具 =====
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x331a0f, roughness: 0.65 });
    const feltMat = new THREE.MeshStandardMaterial({ map: createTableFeltTexture(), roughness: 0.88 });

    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 0.78, 16), woodMat);
    tableBase.position.set(0, 0.39, 0);
    this.scene.add(tableBase);

    const tableRim = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.52, 0.13, 36), woodMat);
    tableRim.position.set(0, 0.82, 0);
    tableRim.receiveShadow = true;
    tableRim.castShadow = true;
    this.scene.add(tableRim);

    const tableFelt = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.02, 36), feltMat);
    tableFelt.position.set(0, 0.89, 0);
    tableFelt.receiveShadow = true;
    this.scene.add(tableFelt);

    // 桌沿黄铜铆钉（精简 DrawCall）
    const rivetMat = new THREE.MeshStandardMaterial({ color: 0xd9ad52, metalness: 0.88, roughness: 0.22 });
    const rivetCount = this.isMobile ? 12 : 18;
    for (let i = 0; i < rivetCount; i++) {
      const a = (i * Math.PI * 2) / rivetCount;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 5), rivetMat);
      rivet.position.set(Math.cos(a) * 1.49, 0.89, Math.sin(a) * 1.49);
      this.scene.add(rivet);
    }

    // 桌上威士忌冰杯 + 筹码叠 + 冒青烟烟灰缸
    const glass1 = buildWhiskeyGlass();
    glass1.position.set(-0.78, 0.9, 0.52);
    this.scene.add(glass1);

    const glass2 = buildWhiskeyGlass();
    glass2.position.set(0.82, 0.9, -0.45);
    this.scene.add(glass2);

    const ashtray = buildAshtrayWithCigar();
    ashtray.position.set(0.74, 0.9, 0.58);
    this.scene.add(ashtray);
    this.cigarEmberPos = new THREE.Vector3(0.7, 0.95, 0.61);

    // 几叠复古筹码
    const chipColors = [0x9e1e26, 0x1c1816, 0xc99a45];
    [
      [-0.88, 0.22, 4],
      [-0.78, 0.34, 3],
      [0.92, 0.28, 5]
    ].forEach(([cx, cz, count], idx) => {
      const cMat = new THREE.MeshStandardMaterial({ color: chipColors[idx % 3], roughness: 0.45 });
      for (let k = 0; k < count; k++) {
        const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.011, 14), cMat);
        chip.position.set(cx + (Math.random() - 0.5) * 0.008, 0.905 + k * 0.012, cz + (Math.random() - 0.5) * 0.008);
        chip.castShadow = true;
        this.scene.add(chip);
      }
    });

    // 目标牌立牌
    this.plaqueGroup = new THREE.Group();
    this.plaqueGroup.position.set(-0.44, 0.9, -0.02);
    this.plaqueGroup.rotation.y = 0.25;
    this.scene.add(this.plaqueGroup);

    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.036, 0.11), woodMat);
    stand.position.set(0, 0.018, 0);
    this.plaqueGroup.add(stand);

    this.plaqueMat = new THREE.MeshStandardMaterial({
      map: createTargetPlaqueTexture('A'),
      roughness: 0.42
    });
    const plaqueCard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.012), [
      woodMat,
      woodMat,
      woodMat,
      woodMat,
      this.plaqueMat,
      this.cardBackMat
    ]);
    plaqueCard.position.set(0, 0.19, 0);
    plaqueCard.rotation.x = -0.14;
    plaqueCard.castShadow = true;
    this.plaqueGroup.add(plaqueCard);

    // 1:1 原版图 1 风格：四位玩家面前各摆一把 3D 金属左轮手枪（含你右手边大特写左轮！）
    this.tableRevolverGroup = new THREE.Group();
    this.scene.add(this.tableRevolverGroup);

    const gunPlacements = [
      // 玩家自己右手边（第一人称大特写左轮！）
      { pos: [0.52, 0.92, 0.76], rotZ: -2.05, scale: 1.38 },
      // 左侧对手面前
      { pos: [-0.88, 0.92, 0.16], rotZ: -0.22, scale: 1.05 },
      // 正对面对手面前
      { pos: [-0.36, 0.92, -0.94], rotZ: 1.05, scale: 1.0 },
      // 右侧对手面前
      { pos: [0.88, 0.92, -0.26], rotZ: 2.85, scale: 1.05 }
    ];
    gunPlacements.forEach((gp) => {
      const rev = buildDetailedRevolver();
      rev.position.set(gp.pos[0], gp.pos[1], gp.pos[2]);
      rev.rotation.x = Math.PI / 2;
      rev.rotation.z = gp.rotZ;
      rev.scale.setScalar(gp.scale);
      this.tableRevolverGroup.add(rev);
    });
    this.tableRevolver = this.tableRevolverGroup;

    this.muzzleFlash = new THREE.PointLight(0xff7722, 0, 6);
    this.muzzleFlash.position.set(0, 1.3, 0.2);
    this.scene.add(this.muzzleFlash);

    // 中央暗牌堆
    this.pileGroup = new THREE.Group();
    this.pileGroup.position.set(0, 0.905, 0.1);
    this.scene.add(this.pileGroup);

    // 骰子模式第一人称桌面道具：你自己面前的皮革骰盅 + 实时 3D 立体象牙骰子 + 2 瓶深翡翠毒药瓶！
    this.myDicePropsGroup = new THREE.Group();
    this.myDicePropsGroup.visible = false;
    this.scene.add(this.myDicePropsGroup);

    const myCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.108, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0x26140b, roughness: 0.58 })
    );
    myCup.position.set(-0.56, 1.01, 0.66);
    myCup.rotation.z = 0.22;
    this.myDicePropsGroup.add(myCup);

    this.myDiceCubesGroup = new THREE.Group();
    this.myDicePropsGroup.add(this.myDiceCubesGroup);

    this.myPoisonGroup = new THREE.Group();
    this.myPoisonGroup.position.set(0.52, 0.9, 0.68);
    this.myDicePropsGroup.add(this.myPoisonGroup);

    // 烟灰缸袅袅上升的青烟（轻量粒子）
    const smokeGeo = new THREE.SphereGeometry(0.022, 5, 5);
    const smokeCount = this.isMobile ? 5 : 8;
    for (let i = 0; i < smokeCount; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xcfc4b8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false
      });
      const sm = new THREE.Mesh(smokeGeo, sMat);
      sm.userData.life = Math.random();
      this.scene.add(sm);
      this.smokeParticles.push(sm);
    }

    // 漂浮酒馆暖金微尘（精简粒子数）
    const pCount = this.isMobile ? 24 : 45;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 6.5;
      pPos[i * 3 + 1] = 0.85 + Math.random() * 2.4;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 5.5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffd594,
      size: 0.024,
      transparent: true,
      opacity: 0.36
    });
    this.dustParticles = new THREE.Points(pGeo, pMat);
    this.scene.add(this.dustParticles);
  }

  _bindInteractions() {
    const onDown = (e) => {
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX ?? (e.touches && e.touches[0].clientX) ?? 0;
    };

    const onMove = (e) => {
      if (!this.isDragging) return;
      const x = e.clientX ?? (e.touches && e.touches[0].clientX) ?? 0;
      const dx = x - this.dragStartX;
      if (Math.abs(dx) > 6) this.dragMoved = true;
      this.targetYaw = Math.max(-0.44, Math.min(0.44, this.targetYaw + dx * 0.0028));
      this.dragStartX = x;
    };

    const onUp = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved) {
        const clientX = e.clientX ?? (e.changedTouches && e.changedTouches[0].clientX) ?? 0;
        const clientY = e.clientY ?? (e.changedTouches && e.changedTouches[0].clientY) ?? 0;
        this._handleTap(clientX, clientY);
      }
    };

    this.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  _handleTap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hitTargets = [];
    this.seats.forEach((rig, playerId) => {
      rig.hitBox.userData.playerId = playerId;
      hitTargets.push(rig.hitBox);
    });

    const hits = this.raycaster.intersectObjects(hitTargets, false);
    if (hits.length > 0 && this.onClickOpponent) {
      this.onClickOpponent(hits[0].object.userData.playerId);
    }
  }

  syncState(roomState, myId) {
    if (!roomState || !roomState.game) return;
    const game = roomState.game;
    this.currentMode = game.mode;

    // 桌心目标牌立牌在原版里已在左上角 ACE'S TABLE 清晰显示，缩小侧放不挡正中央视路
    this.plaqueGroup.position.set(-0.52, 0.9, -0.35);
    this.plaqueGroup.scale.setScalar(0.68);
    this.plaqueGroup.visible = game.mode === 'deck';
    this.tableRevolver.visible = game.mode === 'deck';
    this.pileGroup.visible = game.mode === 'deck';
    this.myDicePropsGroup.visible = game.mode === 'dice';

    if (game.mode === 'dice') {
      const me = roomState.players.find((p) => p.id === myId);
      if (me) {
        this._rebuildMy3DDice(me.dice || []);
        this._rebuildPoisonBottles(this.myPoisonGroup, me.maxPoison || 2, me.poisonDrunk || 0, 1.18);
      }
    }

    if (game.mode === 'deck' && game.targetCard !== this.currentTargetCard) {
      this.currentTargetCard = game.targetCard;
      this.plaqueMat.map = createTargetPlaqueTexture(game.targetCard);
      this.plaqueMat.needsUpdate = true;
    }

    if (game.mode === 'deck') {
      const targetCount = Math.min(14, game.pileCount || 0);
      if (targetCount < this.lastPileCount) this._clearPile();
      while (this.pileMeshes.length < targetCount) this._addPileCard();
      this.lastPileCount = game.pileCount || 0;
    }

    const opponents = roomState.players.filter((p) => p.id !== myId);
    // 1:1 复刻原版图 1 座位空间感：左右对手大幅拉近，压迫感与立体景深翻倍！
    const seatLayouts = {
      1: [{ pos: [0, 0.72, -1.72], rotY: 0 }],
      2: [
        { pos: [-1.25, 0.72, -1.08], rotY: 0.65 },
        { pos: [1.25, 0.72, -1.08], rotY: -0.65 }
      ],
      3: [
        { pos: [-1.42, 0.74, -0.42], rotY: 0.92 },
        { pos: [0, 0.72, -1.76], rotY: 0 },
        { pos: [1.42, 0.74, -0.42], rotY: -0.92 }
      ]
    };
    const layout = seatLayouts[opponents.length] || seatLayouts[3];

    const activeIds = new Set(opponents.map((o) => o.id));
    for (const [pid, rig] of this.seats.entries()) {
      if (!activeIds.has(pid)) {
        this.scene.remove(rig.root);
        this.seats.delete(pid);
      }
    }

    opponents.forEach((opp, idx) => {
      let rig = this.seats.get(opp.id);
      if (!rig || rig.characterId !== opp.characterId) {
        if (rig) this.scene.remove(rig.root);
        rig = buildSculptedAnimalCharacter(opp.characterId, this.cardBackMat);
        rig.characterId = opp.characterId;
        this.scene.add(rig.root);
        this.seats.set(opp.id, rig);
      }

      const slot = layout[idx] || layout[0];
      rig.root.position.set(slot.pos[0], slot.pos[1], slot.pos[2]);
      rig.root.rotation.y = slot.rotY;

      rig.state.alive = opp.alive;
      rig.state.isTurn = game.phase === 'playing' && game.turnPlayerId === opp.id;
      rig.state.turnTargetId = game.turnPlayerId;

      rig.handCardsGroup.visible = game.mode === 'deck' && opp.alive;
      rig.dicePropsGroup.visible = game.mode === 'dice';

      if (game.mode === 'deck') {
        const count = opp.cardCount || 0;
        if (rig.lastCardCount !== count) {
          if (rig.lastCardCount > count && opp.alive) {
            this.triggerCardThrow(opp.id, Math.min(3, rig.lastCardCount - count));
          }
          this._rebuildCharacterHand(rig, count);
          rig.lastCardCount = count;
        }
      } else {
        this._rebuildCharacterPoisons(rig, opp.maxPoison || 2, opp.poisonDrunk || 0);
      }
    });
  }

  _rebuildCharacterHand(rig, count) {
    while (rig.handCardsGroup.children.length > 0) {
      rig.handCardsGroup.remove(rig.handCardsGroup.children[0]);
    }
    const safeCount = Math.max(0, Math.min(6, count));
    for (let i = 0; i < safeCount; i++) {
      const card = new THREE.Mesh(this.cardGeo, [
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardBackMat,
        this.cardEdgeMat
      ]);
      const mid = (safeCount - 1) / 2;
      const offset = i - mid;
      card.position.set(offset * 0.072, Math.abs(offset) * -0.012, -Math.abs(offset) * 0.009);
      card.rotation.z = -offset * 0.145;
      card.rotation.x = -0.16;
      card.castShadow = true;
      rig.handCardsGroup.add(card);
    }
  }

  _rebuildCharacterPoisons(rig, maxPoison, drunk) {
    const key = `${maxPoison}_${drunk}`;
    if (rig.lastPoisonKey === key) return;
    rig.lastPoisonKey = key;
    this._rebuildPoisonBottles(rig.poisonGroup, maxPoison, drunk, 1.0);
  }

  /**
   * 精致深翡翠玻璃毒药瓶（透明深绿玻璃 + 内部暗绿发光毒液 + 软木塞，彻底告别荧光塑料棒）
   */
  _rebuildPoisonBottles(container, maxPoison, drunk, scale = 1.0) {
    const key = `${maxPoison}_${drunk}_${scale}`;
    if (container.userData.poisonKey === key) return;
    container.userData.poisonKey = key;

    while (container.children.length > 0) {
      container.remove(container.children[0]);
    }

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x163822,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.56
    });
    const liquidMat = new THREE.MeshStandardMaterial({
      color: 0x1d8a42,
      emissive: 0x0d4f22,
      emissiveIntensity: 0.65,
      roughness: 0.2
    });
    const corkMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.88 });
    const labelMat = new THREE.MeshStandardMaterial({ color: 0x9c8868, roughness: 0.85 });

    for (let i = 0; i < maxPoison; i++) {
      const isDrunk = i < drunk;
      const bGroup = new THREE.Group();
      bGroup.scale.setScalar(scale);

      const glassBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.13, 12), glassMat);
      glassBody.position.y = 0.065;
      bGroup.add(glassBody);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 0.045, 10), glassMat);
      neck.position.y = 0.15;
      bGroup.add(neck);

      // 复古做旧纸标签环
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0395, 0.045, 12, 1, true), labelMat);
      label.position.y = 0.068;
      bGroup.add(label);

      if (!isDrunk) {
        const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.095, 10), liquidMat);
        liquid.position.y = 0.052;
        bGroup.add(liquid);

        const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.024, 8), corkMat);
        cork.position.y = 0.18;
        bGroup.add(cork);
      }

      bGroup.position.set(i * 0.105 * scale, isDrunk ? 0.036 : 0, 0);
      if (isDrunk) bGroup.rotation.z = Math.PI / 2.05;
      container.add(bGroup);
    }
  }

  /**
   * 骰子模式：在自己面前的原木牌桌上渲染真实 3D 立体象牙骰子（顶面精准显示你的点数！）
   */
  _rebuildMy3DDice(diceArr) {
    const key = (diceArr || []).join(',');
    if (this.myDiceCubesGroup.userData.diceKey === key) return;
    this.myDiceCubesGroup.userData.diceKey = key;

    while (this.myDiceCubesGroup.children.length > 0) {
      this.myDiceCubesGroup.remove(this.myDiceCubesGroup.children[0]);
    }

    if (!this._dieFaceMats) {
      this._dieFaceMats = {};
      for (let f = 1; f <= 6; f++) {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#e8dcc2';
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#9c8660';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, 120, 120);
        const pips = {
          1: [[64, 64]],
          2: [[36, 36], [92, 92]],
          3: [[34, 34], [64, 64], [94, 94]],
          4: [[36, 36], [92, 36], [36, 92], [92, 92]],
          5: [[34, 34], [94, 34], [64, 64], [34, 94], [94, 94]],
          6: [[36, 32], [92, 32], [36, 64], [92, 64], [36, 96], [92, 96]]
        };
        ctx.fillStyle = f === 1 ? '#9e1c22' : '#1c140e';
        (pips[f] || []).forEach(([px, py]) => {
          ctx.beginPath();
          ctx.arc(px, py, f === 1 ? 15 : 11, 0, Math.PI * 2);
          ctx.fill();
        });
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        this._dieFaceMats[f] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
      }
      this._dieSideMat = new THREE.MeshStandardMaterial({ color: 0xd9cab0, roughness: 0.42 });
      this._dieGeo = new THREE.BoxGeometry(0.088, 0.088, 0.088);
    }

    const n = diceArr.length;
    const mid = (n - 1) / 2;
    diceArr.forEach((face, idx) => {
      const topMat = this._dieFaceMats[face] || this._dieSideMat;
      const cube = new THREE.Mesh(this._dieGeo, [
        this._dieSideMat,
        this._dieSideMat,
        topMat, // +Y 顶面显示真实点数！
        this._dieSideMat,
        this._dieSideMat,
        this._dieSideMat
      ]);
      const offset = idx - mid;
      cube.position.set(offset * 0.13 + (Math.random() - 0.5) * 0.02, 0.945, 0.56 + Math.abs(offset) * 0.025);
      cube.rotation.y = (Math.random() - 0.5) * 0.55;
      this.myDiceCubesGroup.add(cube);
    });
  }

  _clearPile() {
    this.pileMeshes.forEach((m) => this.pileGroup.remove(m));
    this.pileMeshes = [];
  }

  _addPileCard() {
    const card = new THREE.Mesh(this.cardGeo, [
      this.cardEdgeMat,
      this.cardEdgeMat,
      this.cardEdgeMat,
      this.cardEdgeMat,
      this.cardBackMat,
      this.cardBackMat
    ]);
    card.rotation.x = Math.PI / 2;
    card.rotation.z = (Math.random() - 0.5) * 1.4;
    const idx = this.pileMeshes.length;
    card.position.set((Math.random() - 0.5) * 0.18, idx * 0.008, (Math.random() - 0.5) * 0.18);
    card.castShadow = true;
    card.receiveShadow = true;
    this.pileGroup.add(card);
    this.pileMeshes.push(card);
  }

  triggerCardThrow(playerId, count = 1) {
    const rig = this.seats.get(playerId);
    const startPos = new THREE.Vector3(0, 1.08, 1.65);
    if (rig) {
      rig.state.playAnim = 1.0;
      rig.handCardsGroup.getWorldPosition(startPos);
    }

    for (let i = 0; i < count; i++) {
      const card = new THREE.Mesh(this.cardGeo, [
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardEdgeMat,
        this.cardBackMat,
        this.cardBackMat
      ]);
      card.position.copy(startPos);
      this.scene.add(card);
      this.flyingCards.push({
        mesh: card,
        start: startPos.clone(),
        end: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.94 + i * 0.01, 0.1 + (Math.random() - 0.5) * 0.18),
        t: -i * 0.14
      });
    }
  }

  triggerStare(fromId, targetId) {
    const now = performance.now();
    const targetRig = this.seats.get(targetId);
    const fromRig = this.seats.get(fromId);
    if (targetRig) {
      targetRig.state.stareUntil = now + 2300;
      targetRig.state.stareDir = (Math.random() > 0.5 ? 1 : -1) * 0.22;
      const angle = Math.atan2(targetRig.root.position.x, -targetRig.root.position.z);
      this.targetYaw = Math.max(-0.4, Math.min(0.4, -angle * 0.42));
    }
    if (fromRig) {
      fromRig.state.stareUntil = now + 2300;
      fromRig.state.stareDir = 0.18;
    }
  }

  triggerGunshotFlash() {
    this.muzzleFlash.intensity = 18;
  }

  getOpponentScreenAnchors() {
    const result = {};
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.seats.forEach((rig, playerId) => {
      // 1:1 复刻原版图 2：纯浮空立体白字漂浮在角色头顶正上方！
      const worldPos = new THREE.Vector3(0, 1.38, 0.05);
      rig.root.localToWorld(worldPos);
      worldPos.project(this.camera);
      result[playerId] = {
        x: (worldPos.x * 0.5 + 0.5) * w,
        y: (-worldPos.y * 0.5 + 0.5) * h,
        visible: worldPos.z < 1
      };
    });
    return result;
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (document.hidden) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const now = performance.now();

    // 吊灯微幅摆动 + 轻微烛光摇曳
    this.lampGroup.rotation.z = Math.sin(elapsed * 0.85) * 0.04;
    this.lampGroup.rotation.x = Math.cos(elapsed * 0.65) * 0.02;
    this.mainSpot.intensity = 23.5 + Math.sin(elapsed * 6.8) * 0.85;

    if (this.muzzleFlash.intensity > 0.05) {
      this.muzzleFlash.intensity *= 0.82;
    } else {
      this.muzzleFlash.intensity = 0;
    }

    // 烟灰缸青烟缓缓飘升
    this.smokeParticles.forEach((sm, idx) => {
      sm.userData.life += dt * 0.32;
      if (sm.userData.life > 1) sm.userData.life = 0;
      const p = sm.userData.life;
      sm.position.set(
        this.cigarEmberPos.x + Math.sin(elapsed * 1.6 + idx) * 0.04 * p,
        this.cigarEmberPos.y + p * 0.55,
        this.cigarEmberPos.z + Math.cos(elapsed * 1.3 + idx) * 0.03 * p
      );
      const scale = 0.5 + p * 2.2;
      sm.scale.setScalar(scale);
      sm.material.opacity = Math.sin(p * Math.PI) * 0.16;
    });

    this.dustParticles.rotation.y = elapsed * 0.025;

    if (!this.isDragging) {
      this.targetYaw *= 0.986;
    }
    this.currentYaw += (this.targetYaw - this.currentYaw) * 0.1;
    const lookX = -Math.sin(this.currentYaw) * 2.1;
    const lookZ = -0.35 - (1 - Math.cos(this.currentYaw)) * 0.7;
    this.camera.lookAt(lookX, 0.96, lookZ);

    // 角色生动动画（呼吸、转头盯当前出牌者、轮到前倾亮灯、盯人鬼畜歪头伸脖子、死亡趴桌）
    this.seats.forEach((rig, pid) => {
      const st = rig.state;
      const t = elapsed + st.phaseOffset;

      if (!st.alive) {
        rig.bodyPivot.rotation.x += (1.18 - rig.bodyPivot.rotation.x) * 0.1;
        rig.bodyPivot.position.y += (-0.18 - rig.bodyPivot.position.y) * 0.1;
        rig.headGroup.rotation.z += (0.35 - rig.headGroup.rotation.z) * 0.1;
        if (rig.reliefMat) {
          rig.reliefMat.color.lerp(new THREE.Color(0x473939), 0.08);
          rig.reliefMat.emissiveIntensity = 0.02;
        }
        return;
      }

      if (rig.reliefMat) rig.reliefMat.color.lerp(new THREE.Color(0xffffff), 0.1);
      const breath = Math.sin(t * 2.1) * 0.016;
      const leanForward = st.isTurn ? 0.12 : 0;
      rig.bodyPivot.rotation.x += (leanForward - rig.bodyPivot.rotation.x) * 0.1;
      rig.bodyPivot.position.y = breath;

      if (st.playAnim > 0) {
        st.playAnim = Math.max(0, st.playAnim - dt * 2.8);
        rig.armsGroup.position.z = Math.sin(st.playAnim * Math.PI) * 0.24;
      } else {
        rig.armsGroup.position.z = 0;
      }

      // 盯人：3D 脖子猛地前伸 + 鬼畜歪头高频抖动 + 危险红光打脸！
      if (now < st.stareUntil) {
        rig.headGroup.rotation.z += (st.stareDir * 1.9 - rig.headGroup.rotation.z) * 0.22;
        rig.headGroup.position.z += (0.24 - rig.headGroup.position.z) * 0.2;
        rig.headGroup.rotation.y = Math.sin(elapsed * 24) * 0.12;
        if (rig.reliefMat) {
          rig.reliefMat.emissive.lerp(rig.stareEmissive, 0.2);
          rig.reliefMat.emissiveIntensity = 0.65;
        }
      } else {
        rig.headGroup.rotation.z += (0 - rig.headGroup.rotation.z) * 0.1;
        rig.headGroup.position.z += (0.04 - rig.headGroup.position.z) * 0.1;

        // 智能微转头：转向正在出牌的人（限制在合理立体角度内，充分发挥 3D 深度视差不穿帮！）
        let targetHeadYaw = Math.sin(t * 0.72) * 0.14;
        if (st.turnTargetId && st.turnTargetId !== pid) {
          const targetSeat = this.seats.get(st.turnTargetId);
          if (targetSeat) {
            const dx = targetSeat.root.position.x - rig.root.position.x;
            const dz = targetSeat.root.position.z - rig.root.position.z;
            const worldYaw = Math.atan2(dx, dz);
            let relYaw = worldYaw - rig.root.rotation.y;
            while (relYaw > Math.PI) relYaw -= Math.PI * 2;
            while (relYaw < -Math.PI) relYaw += Math.PI * 2;
            targetHeadYaw = Math.max(-0.32, Math.min(0.32, relYaw * 0.55));
          } else {
            const dx = 0 - rig.root.position.x;
            const dz = 2.1 - rig.root.position.z;
            const worldYaw = Math.atan2(dx, dz);
            let relYaw = worldYaw - rig.root.rotation.y;
            while (relYaw > Math.PI) relYaw -= Math.PI * 2;
            while (relYaw < -Math.PI) relYaw += Math.PI * 2;
            targetHeadYaw = Math.max(-0.28, Math.min(0.28, relYaw * 0.5));
          }
        }
        rig.headGroup.rotation.y += (targetHeadYaw - rig.headGroup.rotation.y) * 0.08;
        rig.headGroup.rotation.x = Math.sin(t * 1.1) * 0.04;

        if (rig.reliefMat) {
          rig.reliefMat.emissive.lerp(st.isTurn ? rig.turnEmissive : rig.baseEmissive, 0.1);
          rig.reliefMat.emissiveIntensity = st.isTurn ? 0.36 : 0.16;
        }
      }
    });

    // 飞牌抛物线动画
    for (let i = this.flyingCards.length - 1; i >= 0; i--) {
      const fc = this.flyingCards[i];
      fc.t += dt * 3.1;
      if (fc.t < 0) continue;
      if (fc.t >= 1) {
        this.scene.remove(fc.mesh);
        this.flyingCards.splice(i, 1);
      } else {
        fc.mesh.position.lerpVectors(fc.start, fc.end, fc.t);
        fc.mesh.position.y += Math.sin(fc.t * Math.PI) * 0.34;
        fc.mesh.rotation.x = fc.t * Math.PI * 1.5;
        fc.mesh.rotation.y = fc.t * 4.5;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.TavernScene3D = TavernScene3D;
window.dispatchEvent(new Event('tavern3d-ready'));
