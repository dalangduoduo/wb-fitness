# 我AI健身 · 最终交付说明

> 项目完成日期：2026-08-13
> 交付范围：基于 `exercises-dataset`（1324 个动作）构建的个人非商业「AI 健身教练」Web 应用
> 副标题：让科学训练变得更简单

---

## 一、项目概况

| 项 | 说明 |
|---|---|
| 前端 | 纯 HTML5 + CSS3 + 原生 JS，无框架、无构建，可直接部署 GitHub Pages |
| 后端 | Node.js + Express（`backend/` 子目录），静态资源 + AI API 同端口 |
| AI 服务 | DeepSeek（`deepseek-chat`），模型可替换（`backend/.env` 的 `AI_MODEL`） |
| 数据 | `data/exercises.json` 1324 条 × 15 字段，10 语言教学文本（含中文），媒体 © Gym visual |
| 页面 | 9 个：首页 / 动作库 / 详情 / 制定计划 / 我的计划 / AI 对话 / 训练历史 / 收藏 / 关于 |
| 存储 | localStorage：`wb_theme` / `wb_favorites` / `wb_recent_views` / `wb_profile` / `wb_plan` / `wb_logs` |

## 二、12 阶段成果总览

| 阶段 | 内容 | 状态 |
|---|---|---|
| 1 | 项目分析：1324 条×15 字段、10 语言 0 缺失、equipment 28 种、无 level 需规则推断 | ✅ |
| 2 | 前端重构：品牌「我AI健身」、PC 导航 + 移动 Tab、coach/chat/history/favorites 页面、AI 化首页 | ✅ |
| 3 | 后端建立：Express + cors + dotenv，4 路由骨架，无 Key 时友好错误（message/devMessage 分离） | ✅ |
| 4 | 接入 AI：/api/chat 与 /api/generate-plan 真实 DeepSeek 调用；计划动作按 name 反查补 id/剔除编造 | ✅ |
| 5 | 筛选服务：前端 WBService 与后端 exerciseService 算法对齐（数组器械/模糊肌群/bodyPart），17 项一致性断言 | ✅ |
| 6 | 计划落地：coach 画像提交 → /api/generate-plan → plan.html 渲染 AI 计划卡（字段归一化兼容两套命名） | ✅ |
| 7 | AI 对话：chat.html 接真实 AI（启动探测/离线降级/Markdown 渲染防 XSS/动作卡片），prompt 改自然文本 | ✅ |
| 8 | 数据闭环：plan 打卡（防重复）→ wb_logs；调整时长 → /api/adjust-plan；历史页动作明细 | ✅ |
| 9 | 首页打通：今日训练 = AI 计划本周下一个待练训练日；修复连续天数时区 bug | ✅ |
| 10 | 收藏增强（计数/分类筛选/清空确认）、TESTING.md、DEPLOY.md、about 更新 | ✅ |
| 11 | 全量回归：A/B/C/D/E 五类全部通过（详见本文档第四节） | ✅ |
| 12 | 最终交付：本文档 + 回归脚本归档 tests/ | ✅ |

## 三、核心能力

### 3.1 AI 教练闭环
```
建档(coach) → AI 生成计划(generate-plan) → 首页今日训练指向待练训练日
→ 完成打卡(wb_logs) → 次日自动切下一训练日 → 全完成🎉
→ 调整时长(adjust-plan) → 历史统计(history) → AI 随时答疑(chat)
```

### 3.2 AI 真实性保证（不虚构动作）
- 前端本地先按 器械+部位+目标 筛 ≤30 条、精简字段后送 AI（成本控制）
- 后端按动作名反查数据库 Map：**补 id、剔除编造动作**（generate-plan 与 adjust-plan 双路兜底）
- 计划/推荐中的每个动作都可跳转 `detail.html?id=xxx` 查看真实教学

### 3.3 API 契约（POST，均 JSON）
| 接口 | 输入 | 输出 |
|---|---|---|
| `/api/health` | - | `{ok, exercises, aiConfigured, provider, model}` |
| `/api/chat` | `{message, profile, recentLogs, context}` | `{reply, exercises?}` |
| `/api/generate-plan` | `{profile}` | `{plan:{plan_name, goal, weekly_days, sessions[]}}` |
| `/api/adjust-plan` | `{profile?, currentPlan, minutes}` | `{plan}` |
| `/api/recommend-workout` | `{profile, filters}` | 动作推荐 |

### 3.4 安全与降级
- **API Key 只存 `backend/.env`**（.gitignore 保护），前端永不接触；错误响应 message 为固定文案，不泄露 Key
- 后端未启动 / Key 未配置 → chat 自动切「离线模式」本地规则回复，coach 仅保存画像，页面不白屏
- 余额不足 / 超时 / 非 JSON → 统一友好错误码（AI_BALANCE/AI_TIMEOUT/AI_BAD_JSON…），前端提示可重试

## 四、全量回归结果（2026-08-13）

| 类别 | 测试项 | 结果 |
|---|---|---|
| A 数据与静态页面 | 1324 条/15 字段/10 语言 0 缺失、图片/GIF/版权 0 缺失、9 页面 HTTP 200 | ✅ 全过 |
| B AI API（真实调用） | chat 自然文本 988 字无代码块 + 6 动作可反查；generate-plan 3 天×12 动作全带真实 id；adjust-plan 9 动作全真实 | ✅ 8/8 |
| C 核心流程 | 计划渲染（id+图片+组次+中文部位）、打卡防重（已打卡 true/未打卡 false）、今日训练联动（无打卡→DAY1 / DAY1 已练→DAY2 / 全完成→doneAll） | ✅ 全过 |
| D 错误兜底 | 离线降级、AI_BAD_JSON、编造剔除、友好错误不泄 Key、清空 confirm | ✅ 5/5 |
| E 前后端一致性 | equipment 单值/数组、muscle 精确/模糊、bodyPart 单值/数组、query 组合、关键字搜索、slimForAI 字段、getRandom、estimateLevel | ✅ 11/11 |

> 回归脚本已归档 `tests/`：`_regression_b.js`（真实 AI，约 1-2 分钟）、`_regression_e.js`、`_regression_cd.js`（纯本地秒级）。从项目根目录运行 `node tests/xxx.js` 即可。

## 五、如何运行

```bash
# 完整模式（含 AI，推荐）
cd backend
npm install
cp .env.example .env   # 填入 AI_API_KEY
node server.js         # → http://localhost:8642
```

```bash
# 纯静态模式（无 AI，自动降级离线）
python -m http.server 8000   # 或部署 GitHub Pages
```

详细部署（本地 / GitHub Pages / 自有服务器 + pm2 + Nginx）见 [DEPLOY.md](DEPLOY.md)。

## 六、数据与版权

- 数据源 `exercises-dataset`，媒体 © Gym visual，每个动作详情页展示 attribution 版权
- `NOTICE.md` / `LICENSE` / 原始 `index_browser.html`（16MB 备份）保留未动
- `data/` `images/` `videos/` 原始数据未做任何删改

## 七、已知边界与后续建议

1. **17MB JSON 首次加载**：纯静态部署需等待数秒；建议服务器开启 gzip 压缩（Express 可加 `compression` 中间件）。
2. **AI 回复不确定性**：同一画像的计划动作可能不同（LLM 特性），真实性已由反查兜底保证。
3. **推荐后续方向**：计划分享/导出（JSON 下载）、每周训练报告、动作完成度统计、PWA 离线缓存、视频延迟加载优化。
4. **浏览器兼容**：以 Chrome / Edge 最新版为准。
