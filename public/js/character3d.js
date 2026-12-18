// 32,000 面真实 3D 深度位移 + PBR 法线立体角色引擎（Three.js）
// 将高精凶狠 UE5 质感角色图 + AI Depth-Anything 3D 深度图 + 烘焙法线图结合，
// 在 3D 空间真实凸起鼻吻、眉骨、牛角、獠牙、宽肩与皮衣褶皱，实现真实 3D 视差、动态阴影高光与自然桌沿握牌！

import * as THREE from '/vendor/three/three.module.js';

const CHAR_ASSETS = {
  fox: {
    color: '/assets/char-3d-fox.png',
    depth: '/assets/depth-3d-fox.png',
    normal: '/assets/normal-3d-fox.png',
    pawColor: 0x8f3816,
    cuffColor: 0x2a1414,
    eyeGlow: 0xffa62b,
    hasCigar: false
  },
  hound: {
    color: '/assets/char-3d-hound.png',
    depth: '/assets/depth-3d-hound.png',
    normal: '/assets/normal-3d-hound.png',
    pawColor: 0x1d1a1c,
    cuffColor: 0x181514,
    eyeGlow: 0x6ecbff,
    hasCigar: false
  },
  bull: {
    color: '/assets/char-3d-bull.png',
    depth: '/assets/depth-3d-bull.png',
    normal: '/assets/normal-3d-bull.png',
    pawColor: 0x3b2418,
    cuffColor: 0x211c19,
    eyeGlow: 0xff5a2b,
    hasCigar: true
  },
  boar: {
    color: '/assets/char-3d-boar.png',
    depth: '/assets/depth-3d-boar.png',
    normal: '/assets/normal-3d-boar.png',
    pawColor: 0x4a3b31,
    cuffColor: 0x362417,
    eyeGlow: 0xffc83b,
    hasCigar: false
  }
};

const _loader = new THREE.TextureLoader();

/**
 * 创建带自然向后包裹曲率的高分段 3D 位移雕塑底网（128x128 = 32,768 三角面）
 * 让角色肩膀与脸侧向后包裹出真实立体厚度，再由 AI 深度图精准向前凸起五官/牛角/胸膛
 */
function createCurvedReliefGeometry(width = 1.22, height = 1.22, segs = 128) {
  const geo = new THREE.PlaneGeometry(width, height, segs, segs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);  // -1 ~ 1
    const ny = y / (height * 0.5); // -1 ~ 1
    // 圆柱式自然体态包裹曲率（中心微凸、两侧肩背向后弯折）
    const wrapZ = -0.22 * (nx * nx) - 0.05 * Math.max(0, ny) * Math.max(0, ny);
    pos.setZ(i, wrapZ);
  }
  geo.computeVertexNormals();
  return geo;
}

const _sharedReliefGeo = createCurvedReliefGeometry(1.26, 1.26, 128);

export function buildSculptedAnimalCharacter(characterId, cardBackMat) {
  const cfg = CHAR_ASSETS[characterId] || CHAR_ASSETS.fox;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group(); // 控制呼吸、前倾、死亡倒桌
  root.add(bodyPivot);

  const headGroup = new THREE.Group(); // 控制转头看向当前出牌者 + 盯人歪头前冲
  bodyPivot.add(headGroup);

  const colorTex = _loader.load(cfg.color);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 8;

  const depthTex = _loader.load(cfg.depth);
  const normalTex = _loader.load(cfg.normal);

  // 核心 32,768 面真实 3D 深度位移 + PBR 法线立体角色体！
  const reliefMat = new THREE.MeshStandardMaterial({
    map: colorTex,
    displacementMap: depthTex,
    displacementScale: 0.52,
    displacementBias: -0.1,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(1.75, 1.75),
    transparent: true,
    alphaTest: 0.22,
    roughness: 0.54,
    metalness: 0.08,
    side: THREE.FrontSide,
    emissive: new THREE.Color(0x1f130c),
    emissiveMap: colorTex,
    emissiveIntensity: 0.16
  });

  const bodyMesh = new THREE.Mesh(_sharedReliefGeo, reliefMat);
  // 下沉位置使腰部与垂臂自然藏于厚重红绒牌桌边缘后方，只露出宽厚肩胸与凶狠头颅！
  bodyMesh.position.set(0, 0.62, -0.06);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  headGroup.add(bodyMesh);

  // 实体暗色立体背壳（补齐厚重体积轮廓，确保大角度斜视绝不穿帮薄如纸）
  const backShellMat = new THREE.MeshStandardMaterial({
    color: 0x120c09,
    roughness: 0.9
  });
  const backTorso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), backShellMat);
  backTorso.scale.set(1.12, 1.05, 0.62);
  backTorso.position.set(0, 0.36, -0.22);
  headGroup.add(backTorso);

  const backHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), backShellMat);
  backHead.position.set(0, 0.88, -0.18);
  headGroup.add(backHead);

  // 公牛专属嘴角冒烟雪茄（在 3D 凸起吻部前方真实延伸）
  if (cfg.hasCigar) {
    const cigar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.011, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0x452514, roughness: 0.8 })
    );
    cigar.rotation.x = Math.PI / 2;
    cigar.rotation.z = 0.25;
    cigar.position.set(0.085, 0.72, 0.34);
    headGroup.add(cigar);

    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5214 })
    );
    ember.position.set(0.102, 0.715, 0.405);
    headGroup.add(ember);
  }

  // ===== 桌沿精致握牌双手（贴合牌桌边缘托起 3D 牌扇，无生硬长圆柱胳膊） =====
  const armsGroup = new THREE.Group();
  bodyPivot.add(armsGroup);

  const pawMat = new THREE.MeshStandardMaterial({ color: cfg.pawColor, roughness: 0.68 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: cfg.cuffColor, roughness: 0.75 });

  [-1, 1].forEach((side) => {
    // 紧贴桌沿的暗色袖口/手腕
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 10), cuffMat);
    wrist.position.set(side * 0.16, 0.19, 0.45);
    wrist.rotation.x = Math.PI / 2.2;
    wrist.rotation.z = side * 0.32;
    armsGroup.add(wrist);

    // 紧扣牌背的毛绒/暗色手掌
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), pawMat);
    palm.scale.set(1.08, 0.78, 1.15);
    palm.position.set(side * 0.12, 0.21, 0.51);
    palm.castShadow = true;
    armsGroup.add(palm);

    // 3 根自然扣住牌面的手指
    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8), pawMat);
      finger.position.set(side * 0.088 + f * 0.017, 0.238, 0.548);
      finger.rotation.x = -0.38;
      armsGroup.add(finger);
    }
  });

  // 角色手里握着的 3D 立体扑克牌扇
  const handCardsGroup = new THREE.Group();
  handCardsGroup.position.set(0, 0.295, 0.55);
  armsGroup.add(handCardsGroup);

  // 骰子模式道具（皮革骰盅 + 发光绿毒药瓶）
  const dicePropsGroup = new THREE.Group();
  dicePropsGroup.position.set(0, 0.18, 0.66);
  root.add(dicePropsGroup);

  const cupMat = new THREE.MeshStandardMaterial({ color: 0x351c10, roughness: 0.58 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a853, metalness: 0.88, roughness: 0.26 });
  const diceCup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.2, 16), cupMat);
  diceCup.position.set(-0.15, 0.1, 0);
  diceCup.castShadow = true;
  dicePropsGroup.add(diceCup);

  const cupBand = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.009, 8, 18), brassMat);
  cupBand.rotation.x = Math.PI / 2;
  cupBand.position.set(-0.15, 0.03, 0);
  dicePropsGroup.add(cupBand);

  const poisonGroup = new THREE.Group();
  poisonGroup.position.set(0.14, 0, 0);
  dicePropsGroup.add(poisonGroup);

  // （灯光统一由场景级高效三点光负责，避免多 PointLight 导致 WebGL Shader 溢出；用材质自发光强度表现回合高亮与盯人红光！）

  // 点击判定碰撞盒（直接点击角色发动盯人）
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.32, 0.8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.72, 0.12);
  root.add(hitBox);

  return {
    root,
    bodyPivot,
    headGroup,
    reliefMat,
    armsGroup,
    handCardsGroup,
    dicePropsGroup,
    poisonGroup,
    hitBox,
    cardBackMat,
    baseEmissive: new THREE.Color(0x24160d),
    turnEmissive: new THREE.Color(0x523414),
    stareEmissive: new THREE.Color(0x7a1616),
    state: {
      alive: true,
      isTurn: false,
      stareUntil: 0,
      stareDir: 0,
      playAnim: 0,
      phaseOffset: Math.random() * Math.PI * 2
    }
  };
}
