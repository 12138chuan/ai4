# 姚佳男 · 个人网站（ai4）

苏州大学 2026 级 · 人工智能 · 学号 2662404078

一个纯静态、零依赖、零构建的个人网站。首页是照片壁纸轮播 + 可滚动可选中的自我介绍；
往里有 AI 画坊、课程知识串联、两次课程作业。所有页面都可以直接双击打开，也可以原样放在
GitHub Pages 上。

---

## 一、这次更新了什么

| 页面 | 内容 |
|---|---|
| `index.html` | 首页：6 张照片壁纸自动轮播；中间是简单自我介绍，文字可选中 |
| `painting.html` | AI 画坊：文字生成画面、10 种画风（含彩铅手稿 / 蓝调手稿）、参考图取色、可选在线模型、下载与历史 |
| `knowledge.html` | 知识串联：16 节点 / 18 关系概念地图（筛选、主线播放、节点索引）+ 20 章 + 16 个应用专题 |
| `homework.html` | 作业集合：作业一 AI 工具观察；作业二从零复现 MLP（含在线实验室） |
| `homework/mlp/` | 作业二配套的 MLP 交互讲解（可独立打开） |
| `mlp-quest/` | 原来的「小 P 的 MLP 大冒险」，完整保留，没有改动 |

---

## 二、文件结构

```
ai/
├── index.html                首页
├── painting.html             AI 画坊
├── knowledge.html            知识串联
├── homework.html             两次作业
├── assets/
│   ├── style.css             公共样式 + 首页
│   ├── painting.css          画坊样式
│   ├── knowledge.css         知识串联样式
│   ├── homework.css          作业样式
│   ├── js/
│   │   ├── home.js           壁纸轮播
│   │   ├── painting.js       本地绘画引擎 + 取色 + 在线模型
│   │   ├── knowledge.js      20 章数据与交互
│   │   ├── map.js            可拖拽 / 缩放的概念地图
│   │   └── homework.js       作业切换
│   ├── wallpapers/           6 张壁纸（已裁水印）
│   └── thumb-quest.jpg       小游戏缩略图
├── homework/mlp/             作业二的 MLP 交互页
├── mlp-quest/                小 P 的 MLP 大冒险（原样保留）
└── start.bat                 本地预览
```

---

## 三、本地预览

**方法 1（最简单）**：双击 `index.html`。

**方法 2（推荐）**：双击 `start.bat`，会自动打开 <http://127.0.0.1:8080/>。

> 如果 AI 画坊的参考图上传或实验室 iframe 不工作，用方法 2（`file://` 在个别浏览器里有限制）。

---

## 四、第一次上线：把网站放到 GitHub Pages

你的仓库是 `https://github.com/12138chuan/ai4`，网站地址是
`https://12138chuan.github.io/ai4/`。以后所有改动都往这个仓库里加。

### 1. 上传文件

1. 打开 `https://github.com/12138chuan/ai4`。
2. 点右上角 **Add file → Upload files**。
3. 打开解压后的文件夹，把里面的这些**内容**一起拖进去：
   - `index.html`、`painting.html`、`knowledge.html`、`homework.html`
   - `assets/`、`homework/`、`mlp-quest/`
   - `README.md`、`start.bat`
4. 下面写 `initial site`，点 **Commit changes**。

> 同名文件会覆盖；`index.html` 必须在仓库根目录。
> **不要拖最外层的 `ai-site` 文件夹**，要拖它里面的文件，否则网址会变成 `/ai4/ai-site/`。

### 2. 开启 Pages

1. 进入仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选 **Deploy from a branch**。
3. **Branch** 选 `main`，目录选 `/ (root)`，点 **Save**。
4. 等 1–3 分钟，访问 `https://12138chuan.github.io/ai4/`。

> 仓库必须是 **Public**；免费账号的 Pages 只对公开仓库开放。
> 如果 404：先看 Settings → Pages 是否显示 “Your site is live at …”，再等一分钟，Ctrl+F5 强刷。

### 3. 以后每次改动的两种方式

**方式 A：网页上传（偶尔改几张图/几个文件）**

- 改文字：打开对应 `.html` → 右上角铅笔 → 改 → Commit。
- 换图片/加文件：**Add file → Upload files** → 只拖改过的文件 → 同名覆盖 → Commit。
- 等 1–2 分钟刷新，Ctrl+F5。

**方式 B：GitHub Desktop（推荐，改得多时最省事）**

1. 安装 GitHub Desktop，登录 `12138chuan`。
2. **File → Clone repository → `12138chuan/ai4`**，选一个本地文件夹，例如 `D:\ai4-site`。
3. 以后改文件：直接在这个文件夹里改；或把我给你的新文件覆盖进去。
4. 打开 GitHub Desktop，左下角写一句说明（例如 `update painting styles`），点 **Commit to main**。
5. 点 **Push origin**，等 1–2 分钟刷新网站。

> 不要每次新建仓库；同一个 `ai4` 仓库一直用下去，历史记录还能回退。

### 4. 下一次加功能的最短路径

- **加新页面**：根目录 **Add file → Create new file**，例如 `notes.html`；复制 `knowledge.html` 的 `<header>` 导航，改正文；再到其它 4 个页面的 `<nav>` 里加一行 `<a href="notes.html">新页面</a>`。
- **加画风**：改 `assets/js/painting.js` 里的 `STYLES`，复制一项，改 `name`、`desc`、`palette`。
- **加知识章节**：改 `assets/js/knowledge.js` 里的 `CHAPTERS`。
- **换壁纸**：同名替换 `assets/wallpapers/w1.jpg … w6.jpg`。
- **改作业文字**：`homework.html`；改首页文字：`index.html`。
- **只传改过的文件**，不要每次把整个网站重传。

### 5. 几条不要踩的坑

- 不要把 `index.html` 放进子文件夹；它必须在根目录。
- 不要改文件名大小写（GitHub Pages 区分大小写）。
- 不要用 `C:\...` 或 `/ai4/...` 这种绝对路径，站内链接一律用相对路径（如 `assets/style.css`）。
- 图片替换后如果没变化，先 Ctrl+F5；还不行的，等 2 分钟再看 Pages 的部署状态。

---

## 五、知识地图怎么玩

- 拖动节点、拖动空白处平移、滚轮或按钮缩放。
- 上方按「数据 / 模型 / 训练 / 评价 / 前沿」筛选，只亮起这一层。
- 点 **▶ 沿主线走一遍**，会按「数据 → 表示 → 神经元 → MLP → 损失 → 反向传播 → 优化器 → 学习率 → 过拟合 → 泛化 → 大模型 → 生成模型 → 应用」依次高亮。
- 点任意节点，或点底部节点索引，下方会显示它是什么、上游、下游、教材章节和对应作业。
- 手机端可横向拖动地图，或直接点底部节点索引。

---

## 六、照片是怎么处理的

- 6 张原图都裁掉了底部的抖音号水印；第 2 张还裁掉了手机状态栏与底部工具栏。
- 统一缩到长边 1600px，JPEG 质量 82，单张约 90–200KB，保证手机端加载不慢。
- 首页不放个人头像，只保留壁纸轮播和一段简单自我介绍。
- 想换照片：直接替换 `assets/wallpapers/` 里的同名文件即可，页面不用改。

---

## 七、AI 画坊说明

- **本地引擎**：不是扩散模型，而是一个可复现的程序化绘画器。它把文字里的关键词映射成
  山、海、城、花、人、沙、抽象等构图，再按画风叠色、笔触、纸纹与颗粒。同一个
  prompt + seed 会得到同一张图。
- **手绘手稿**：新增「彩铅手稿 / 蓝调手稿」两种画风。它不是训练出来的模型，而是把
  参考画风拆成纸张、抖线、彩铅排线、手写字、贴纸、星星爱心和小猫涂鸦的规则，
  会画一张手绘小女孩；适合手账、生日、应援一类的画面。
- **参考画风**：上传一张图，用 k-means 提取 5 种主色，替换这次生成的色板；构图仍由文字决定。
- **在线模型**：可选，调用 Pollinations 的免费接口。服务限流或返回额度提示时，会自动回落本地，
  不会把提示卡当成画。选中在线模式时，文字会发送给 Pollinations；本地模式不上传任何内容。
- **下载**：生成后可下载 PNG。

---

## 八、兼容性与隐私

- Chrome / Edge / Firefox / Safari 最近两年版本。
- 手机端已做响应式；首页文字面板在手机上是内部滚动，页面本身也可以滚动。
- 不加载外部字体、图标、统计脚本；所有页面逻辑都在本地。
- 作业二的 MLP 训练完全在浏览器里完成，不上传数据。

---

## 九、说明

本站为《人工智能通识》课程作业与个人作品集。页面中的数据集为教学用的合成数据，
模型规模很小，结论仅用于演示概念，不代表真实应用效果。AI 画坊的本地引擎是
教学用的程序化生成，不是工业级图像模型。
