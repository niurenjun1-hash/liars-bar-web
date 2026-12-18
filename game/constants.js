// 角色、规则常量与嘲讽语配置

const CHARACTERS = [
  {
    id: 'fox',
    name: '狡狐·福克斯',
    enName: 'FOXY',
    title: '老千赌徒',
    avatar: '/assets/char-fox.jpg',
    accent: '#d97736'
  },
  {
    id: 'hound',
    name: '猎犬·布里斯',
    enName: 'BRISTLE',
    title: '冷面杀手',
    avatar: '/assets/char-hound.jpg',
    accent: '#8c9eb5'
  },
  {
    id: 'bull',
    name: '公牛·托尔',
    enName: 'TOAR',
    title: '地下教父',
    avatar: '/assets/char-bull.jpg',
    accent: '#c93b3b'
  },
  {
    id: 'boar',
    name: '野猪·斯卡比',
    enName: 'SCABBY',
    title: '酒馆恶棍',
    avatar: '/assets/char-boar.jpg',
    accent: '#7ea862'
  }
];

const DEFAULT_RULES = {
  mode: 'deck', // 'deck' | 'dice'
  // 骗子牌规则
  chambers: 6,          // 左轮弹巢总格数 (4~8)
  bullets: 1,           // 实弹数量 (1~3)
  handSize: 5,          // 每轮每人手牌数 (4~6)
  maxPlayCards: 3,      // 单次最多出牌数 (3)
  // 骗子骰子规则
  diceCount: 5,         // 每人初始骰子数 (3~6)
  maxPoison: 2,         // 喝满几瓶毒药淘汰 (1~3)
  onesWild: false       // 是否开启“1点万能（传统模式）”
};

const TARGET_CARDS = ['A', 'K', 'Q'];

const CARD_META = {
  A: { label: 'A', name: '黑桃 A', suit: '♠' },
  K: { label: 'K', name: '红心 K', suit: '♥' },
  Q: { label: 'Q', name: '梅花 Q', suit: '♣' },
  JOKER: { label: 'JOKER', name: '小丑 (万能)', suit: '★' }
};

const QUICK_TAUNTS = [
  { id: 'doubt', text: '眼神飘了，肯定在吹牛！', emoji: '🤨' },
  { id: 'honest', text: '真话！不信你掀牌试试！', emoji: '🃏' },
  { id: 'trigger', text: '来吧，试试你的枪法！', emoji: '🔫' },
  { id: 'sweat', text: '我手心全是汗了…', emoji: '😰' },
  { id: 'laugh', text: '哈哈哈，这把稳了！', emoji: '😈' },
  { id: 'drink', text: '干了这瓶毒药吧兄弟！', emoji: '🧪' },
  { id: 'hurry', text: '快点出，别磨蹭！', emoji: '⏳' },
  { id: 'gg', text: '酒馆里没有朋友！', emoji: '🥃' }
];

const AI_NAMES = [
  '酒馆老千 [AI]',
  '午夜赌鬼 [AI]',
  '暗巷孤狼 [AI]',
  '红桃杰克 [AI]'
];

module.exports = {
  CHARACTERS,
  DEFAULT_RULES,
  TARGET_CARDS,
  CARD_META,
  QUICK_TAUNTS,
  AI_NAMES
};
