# 我AI健身 · 端到端测试清单

> 本文档汇总「AI 健身教练」升级项目的验收测试项。分 **静态页面 / AI 后端 / 核心用户流程 / 错误兜底 / 一致性** 五类。
> 标注 ✅ 的为已实测通过项（对应各阶段验收记录），新增改动后建议按清单回归。

---

## 0. 前置准备

```bash
# 1) 安装后端依赖并配置 Key（仅首次）
cd backend
npm install
cp .env.example .env        # 填入 AI_API_KEY

# 2) 启动后端（静态资源 + API 同端口）
node server.js              # 监听 http://localhost:8642

# 3) 健康检查
curl http://localhost:8642/api/health
# → {"ok":true,"exercises":1324,"aiConfigured":true,"provider":"deepseek","model":"deepseek-chat"}
```

---

## A. 数据与静态页面（无需 AI）

| # | 测试项 | 通过标准 | 状态 |
|---|--------|---------|------|
| A1 | exercises.json 可加载 | 1324 条，15 字段，instructions/instruction_steps 0 缺失（10 语言含中文） | ✅ |
| A2 | 全部 9 页面 HTTP 200 | index / exercise / detail / coach / plan / chat / history / favorites / about | ✅ |
| A3 | 动作库分类筛选 | 胸/背/肩/腿/腹/臂 6 分类计数与 filterByCategory 一致 | ✅ |
| A4 | 中英文搜索 | 中文「卧推」「深蹲」与英文名均可命中 | ✅ |
| A5 | 收藏 | 收藏/取消收藏持久化（wb_favorites），收藏页计数、分类筛选、清空正常 | ✅ |
| A6 | 最近浏览 | 自动记录、去重、最多 10 条（wb_recent_views） | ✅ |
| A7 | 深色模式 | wb_theme 持久化，全站配色切换 | ✅ |
| A8 | 详情页媒体 | 图片/GIF 路径由 JSON 提供（已含 images/ 前缀，勿重复拼接），attribution 版权展示 | ✅ |
| A9 | 移动端 | 底部 Tab 5 个（chat 页隐藏），导航汉堡菜单可展开 | ✅ |

## B. AI 后端 API（需 Key，真实调用）

| # | 测试项 | 通过标准 | 状态 |
|---|--------|---------|------|
| B1 | /api/health | ok=true、exercises=1324、aiConfigured=true | ✅ |
| B2 | /api/chat | 返回自然中文 reply（无代码块），exercises 数组内动作均可反查数据库（≤6 个） | ✅ |
| B3 | /api/generate-plan | 返回结构化计划：plan_name/goal/weekly_days/sessions[]，**每个动作必带 id 且可反查**，无编造动作 | ✅ |
| B4 | /api/adjust-plan | 按新时长重排计划，动作 id 真实可反查 | ✅ |
| B5 | 字段归一化 | 前端命名（minutesPerSession/experience/daysPerWeek）与后端（sessionTime/level/days）兼容 | ✅ |

**成本控制**：本地先按 器械+部位+目标 筛 ≤30 条、精简字段后送 AI；搜索/分类/收藏纯本地，不发请求。

## C. 核心用户流程（端到端）

| # | 流程 | 步骤 | 状态 |
|---|------|------|------|
| C1 | 建档 → 生成计划 | coach.html 填画像 → 保存 → 自动调 /api/generate-plan → 存 wb_plan → 跳 plan.html | ✅ |
| C2 | 计划渲染 | plan.html 渲染周计划卡：每日 session + 动作卡（图片/组次/休息，点击跳 detail.html?id=） | ✅ |
| C3 | 今日训练联动 | 首页今日训练 = AI 计划中「本周下一个未练的训练日」；练完自动切下一个；全完成显示 🎉 | ✅ |
| C4 | 打卡闭环 | plan.html 每 session「完成训练」→ 写 wb_logs；同日同 session 防重复；首页训练数据/历史页实时更新 | ✅ |
| C5 | 计划调整 | 「调整时长」→ /api/adjust-plan → 替换 wb_plan → 重渲染 | ✅ |
| C6 | AI 对话 | chat.html 提问 → AI 在线模式真实回复 + 动作卡片；历史上下文（最近 6 条）注入 | ✅ |

## D. 错误兜底

| # | 场景 | 期望表现 | 状态 |
|---|------|---------|------|
| D1 | 后端未启动 / Key 未配置 | 前端自动降级：chat 走本地规则「离线模式」，coach 仅保存画像 | ✅ |
| D2 | AI 返回非 JSON | 后端捕获 AI_BAD_JSON，返回友好错误，不泄露 Key | ✅ |
| D3 | AI 编造动作名 | 后端按 name 反查数据库 Map，补 id / 剔除编造动作 | ✅ |
| D4 | 余额不足 / 超时 | 返回 {ok:false, message:"AI 教练暂时无法连接…", devMessage}，前端提示可重试 | ✅ |
| D5 | 清空收藏误操作 | confirm 二次确认后才执行 | ✅ |

## E. 前后端筛选一致性（17 项断言）

以更完善的前端 WBService 为标准，后端 exerciseService 对齐：

- filterByEquipment 支持**数组**（任一命中即保留）
- filterByMuscle 改为**模糊匹配**（target + muscle_group + secondary_muscles 拼接包含即命中）
- 新增 filterByBodyPart（单值 + 数组）
- query 支持 category / equipment / muscle / bodyPart / keyword
- slimForAI 前后端统一输出字段：id/name/body_part/equipment/target/muscle_group/level

> 回归命令：`cd backend && node --check server.js` 后重启，curl 抽样对比前后端同名查询结果。

---

## 快速回归清单（改动后 2 分钟）

```bash
# 1) 后端语法
cd backend && node --check server.js && node --check routes/*.js

# 2) 服务器健康
curl -s http://localhost:8642/api/health

# 3) 页面可达
for p in index.html exercise.html detail.html coach.html plan.html chat.html history.html favorites.html about.html; do
  curl -s -o /dev/null -w "$p -> %{http_code}\n" http://localhost:8642/$p
done

# 4) 自动化回归脚本（tests/，从项目根目录运行）
node tests/_regression_b.js    # B 类：AI API 真实调用（约 1-2 分钟，消耗少量 token）
node tests/_regression_e.js    # E 类：前后端筛选一致性（纯本地）
node tests/_regression_cd.js   # C+D 类：核心流程逻辑 + 错误兜底（纯本地）
```

> 注：tests/ 脚本依赖 `data/exercises.json` 与 `backend/services/exerciseService.js`，请在项目根目录执行。

---

## 已知边界（非缺陷）

1. **17MB JSON 首次加载**：纯静态部署时需等待数秒；可后续用 gzip（服务器开启压缩即可）。
2. **AI 回复不确定性**：同一画像生成的计划动作可能不同（LLM 特性）；动作真实性由后端反查兜底保证。
3. **本地存储上限**：localStorage 约 5MB，计划/日志数据量很小，无风险；图片视频不走存储。
4. **浏览器兼容**：以 Chrome / Edge 最新版为准。
