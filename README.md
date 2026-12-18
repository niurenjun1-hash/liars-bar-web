# 🥃 骗子酒馆 · LIAR'S BAR（H5 微信开黑联机版）

高度还原 Steam《骗子酒馆》暗黑复古酒馆氛围的 H5 多人联机游戏，支持手机微信内置浏览器直接点开游玩。

## 核心功能
- **双经典模式**：
  - 🃏 **骗子牌（Liar's Deck）**：目标牌 A/K/Q + 万能小丑，扣牌吹牛，输家旋转金属左轮弹巢扣动扳机。
  - 🎲 **骗子骰子（Liar's Dice）**：暗摇骰子竞猜全场点数，输家仰头喝毒药，喝满出局。
- **开黑增强体验**：
  - 🤖 **AI 机器人补位**：支持 1~4 人任意开局。
  - 👀 **恶搞盯人 & 快捷嘲讽**：点击对手头像发动“死死盯人”震动特效，支持快捷语/自定义挑衅。
  - ⚙️ **自定义房间规则**：自由调整左轮弹巢数、实弹数、手牌数、骰子数、致命毒药瓶数、1点万能开关。
  - 🔄 **微信切屏不断线**：切出微信回消息后回到页面自动重连回原座位。

---

## 本地运行测试

```powershell
cd D:\Antigravity_Projects\liars-bar-web
npm install
npm start
```

打开浏览器访问 `http://localhost:3000` 即可体验！

---

## 方式 B：免费云端部署（获得永久网址，发微信群随时开黑）

推荐 **Render** 或 **Zeabur**（均支持免费托管 Node.js + WebSocket）：

### 方案 1：部署到 Render（推荐，已内置 `render.yaml`）
1. 在 GitHub 新建一个仓库（例如 `liars-bar-web`），把本项目代码推送上去。
2. 登录 [render.com](https://render.com)（可用 GitHub 一键登录）。
3. 点击 **New +** → **Web Service** → 选择你的 `liars-bar-web` 仓库。
4. 保持默认配置（Build Command: `npm install`，Start Command: `npm start`，Instance Type 选 **Free**），点击 **Create Web Service**。
5. 等待 1~2 分钟部署完成，你会得到一个 `https://liars-bar-web-xxxx.onrender.com` 的永久网址。
6. 以后想开黑：打开这个网址 → 创建房间 → 点顶部 **【复制微信开黑链接】** → 发到微信群，朋友点开直接进房！

> 提示：Render 免费版在 15 分钟无人访问后会自动休眠，下次打开首次加载约需 20~40 秒唤醒，唤醒后联机零延迟。

### 方案 2：部署到 Zeabur（国内访问速度更友好）
1. 将代码推送到 GitHub 仓库。
2. 登录 [zeabur.com](https://zeabur.com)，新建项目 → 选择 **Deploy from GitHub** → 选中你的仓库（项目已内置 `Dockerfile` 自动识别）。
3. 部署成功后在 Networking 标签页绑定一个免费 `.zeabur.app` 域名即可发微信群开黑！
