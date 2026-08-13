# 我AI健身 · 部署指南

> 纯 HTML5+CSS3+JS 前端 + Node/Express 后端。前端可静态部署（GitHub Pages），
> **AI 功能（对话/生成计划/调整计划）依赖后端**，后端需要单独运行并提供 AI API Key。

## 架构速览

```
浏览器（前端静态页）
  ├─ 动作库/详情/收藏/历史  → 纯本地（fetch data/exercises.json + localStorage）
  └─ AI 功能（chat/plan）   → POST /api/*  → Node/Express 后端 → DeepSeek(可替换)
                                   └─ 后端持有 AI_API_KEY（.env），前端永不接触
```

---

## 方式一：本地完整运行（推荐开发/日常使用）

```bash
# 1) 后端依赖（首次）
cd backend
npm install

# 2) 配置 AI Key
cp .env.example .env
#   编辑 .env，填入 AI_API_KEY=sk-xxxx（platform.deepseek.com 获取）
#   .env 已被 .gitignore 保护，不会提交

# 3) 启动（静态资源 + API 同端口 8642）
node server.js

# 4) 浏览器访问
http://localhost:8642
```

**关闭后端后**：静态页面仍可看（直接双击 index.html 会因 fetch 跨域失败，
请改用 `python -m http.server` 或部署到 Pages）；AI 功能自动进入「离线模式」降级。

---

## 方式二：GitHub Pages 静态部署（无 AI，浏览模式）

1. 新建仓库并推送（**不要**提交 `backend/.env`、`node_modules`、`.git`——.gitignore 已保护）。
2. 仓库 Settings → Pages → Source 选分支根目录 → Save。
3. 访问 `https://<用户名>.github.io/<仓库名>/`。
4. 说明：
   - 动作库、详情、收藏、历史、今日推荐可用；
   - chat 自动显示「离线模式」本地规则回复；
   - coach 仅保存画像，无法生成 AI 计划（提示后端未连接）。

> 提示：`data/exercises.json` 约 17MB，首次加载稍慢；可用 GitHub Actions 压缩后发布
> （见下方「进阶：静态资源瘦身」）。

---

## 方式三：云服务器（完整 AI 功能 · 推荐给小伙伴长期使用）

适合**异地、长期、多人**使用。需要一台 Linux 云主机（轻量应用服务器 2C2G
即可，阿里云/腾讯云活动价几十元/年），项目配套了 `deploy/` 一键脚本。

### 第 1 步：买服务器

- 系统选 **Ubuntu 22.04**（或 Debian/CentOS），配置 2 核 2G 起步；
- 记下公网 IP，设置好 root 密码（或 SSH 密钥）。

### 第 2 步：本地打包上传（排除敏感/可重建文件）

```bash
# 在项目根目录打包（跳过 .env / node_modules / .git / 16MB 备份等）
tar --exclude='backend/node_modules' --exclude='backend/.env' \
    --exclude='.git' --exclude='index_browser.html' --exclude='.workbuddy' \
    --exclude='*.zip' -czf wb-fitness.tar.gz .

# 上传到服务器（Git Bash 自带 scp；密码登录即可）
scp wb-fitness.tar.gz root@<服务器IP>:~/

# 服务器上解压
ssh root@<服务器IP>
tar -xzf wb-fitness.tar.gz && cd exercises-dataset-main
```

> 体积参考：data 17M + images 12M + **videos 127M**（详情页动图，不能省）。
> 首次上传约 1~5 分钟，属正常。

### 第 3 步：一键部署（Node 依赖 + .env + pm2 常驻）

```bash
bash deploy/deploy.sh        # 首次运行会生成 backend/.env 并提示填 Key

nano backend/.env            # 填入 AI_API_KEY=sk-xxxx（platform.deepseek.com 获取）
bash deploy/deploy.sh        # 再次运行，完成安装与启动
```

脚本会依次完成：检测/安装 Node 20 → `npm install --production` →
校验 .env → pm2 启动 `wb-fitness` 并 `pm2 save` → 健康检查。

### 第 4 步：安全组放行端口

云厂商控制台 → 安全组/防火墙 → **放行 TCP 8642**（入方向，0.0.0.0/0）。
随后小伙伴即可访问 `http://<服务器IP>:8642`，AI 功能完整可用。

### 第 5 步（可选）：域名 + HTTPS

按 `deploy/nginx-wb-fitness.conf` 配置 Nginx 反代 8642（gzip 已开启，
17MB 数据压缩传输更快），用 certbot 申请免费证书：

```bash
apt install -y nginx certbot python3-certbot-nginx
sudo cp deploy/nginx-wb-fitness.conf /etc/nginx/sites-available/wb-fitness
# 编辑 server_name 为你的域名后：
sudo ln -s /etc/nginx/sites-available/wb-fitness /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

### 日常运维

| 操作 | 命令 |
|------|------|
| 看状态 | `pm2 status` / `pm2 logs wb-fitness` |
| 更新代码 | 重新上传 → `pm2 restart wb-fitness` |
| 重启服务器后 | pm2 已 `startup` 自启，无需手动 |
| 换 AI 模型 | 改 `backend/.env` 的 AI_PROVIDER/AI_MODEL → `pm2 restart wb-fitness` |

---

---

## 方式四：Vercel 部署（完整 AI 功能 · 免费 · 适合分享）

Vercel 免费版托管静态资源（HTML/CSS/JS/图片/动图/数据）+ Serverless 函数运行
后端 API。**零服务器成本，自动 HTTPS，push 即部署**，最适合分享给 3~10 个朋友。

### 前提

- 代码已推送到 GitHub（方式三之前的步骤）
- 一个 DeepSeek API Key（platform.deepseek.com 获取）

### 第 1 步：导入仓库

1. 打开 https://vercel.com → 用 GitHub 账号登录
2. 点 **Add New → Project** → 选 `dalangduoduo/wb-fitness` 仓库 → **Import**
3. 配置页面保持默认（`vercel.json` 已自动配置好）：
   - Framework Preset：**Other**（不用选 Next.js）
   - Root Directory：`./`（项目根）
   - Build Command：留空（纯静态，无需构建）
   - Install Command：留空（依赖由**根目录 `package.json`** 管理，Vercel 自动 `npm install`）

### 第 2 步：设置环境变量（第 9 步 · API Key）

在 Deploy 按钮上方的 **Environment Variables** 区域添加：

| Name | Value |
|------|-------|
| `AI_API_KEY` | `sk-你的DeepSeek密钥` |
| `AI_PROVIDER` | `deepseek`（可选，默认即 deepseek） |
| `AI_MODEL` | `deepseek-chat`（可选，默认即 deepseek-chat） |

> ⚠️ **千万不要**把 Key 写进代码或 .env 提交到 GitHub——只在 Vercel 控制台
> 这里设置，加密存储在 Vercel，前端永远接触不到。

### 第 3 步：Deploy

点 **Deploy**，等 1~3 分钟。Vercel 会自动：
- 安装后端依赖（express/cors/dotenv，极小）
- 把 HTML/CSS/JS/images/videos/data 作为静态资源上 CDN
- 把 `api/index.js` 部署为 Serverless 函数处理 `/api/*`

部署完成后拿到地址 `https://wb-fitness-xxx.vercel.app`，发给小伙伴即可。
AI 教练功能完整可用，手机浏览器也完美适配。

### 日常运维

| 操作 | 方法 |
|------|------|
| 更新代码 | 本地改完 `git push` → Vercel 自动重新部署（约 1~2 分钟） |
| 改 API Key | Vercel 项目 Settings → Environment Variables → 改值 → Redeploy |
| 换 AI 模型 | 改 `AI_PROVIDER`/`AI_MODEL` 环境变量 → Redeploy |
| 看日志 | Vercel 项目 → Functions → 看实时调用日志 |

### 常见坑（务必阅读）

**⚠️ Serverless 函数依赖必须在根目录 `package.json` 声明**
Vercel 打包 `api/` 目录的函数时，模块解析只认**项目根目录的 `node_modules`**。
不要把 `installCommand` 设成 `cd backend && npm install`——那样依赖会装在
`backend/node_modules`，函数 `require('express')` 在模块加载阶段直接崩溃，
页面报 `FUNCTION_INVOCATION_FAILED`（且本地测试一切正常，极具迷惑性）。
根目录 `package.json` 已声明 express/cors/dotenv，保持现状即可。

**⚠️ 预览地址需要登录是正常的**
部署详情页里的 `xxx-xxx.vercel.app` 是 Preview 地址，默认开启 Vercel 登录保护。
发给小伙伴请用 **Production 域名**（项目页 Domains 里的 `xxx.vercel.app`），它是公开的。
| 免费额度 | Hobby 版 100GB 带宽/月（127M 动图约够 800 次完整浏览） |

### 注意事项

- **带宽**：videos 127M 是大头，免费版 100GB/月够 3~10 人日常使用；流量大时考虑云服务器（方式三）
- **冷启动**：Serverless 函数闲置后首次调用有 ~1s 冷启动延迟，属正常
- **函数大小**：后端依赖极小（express/cors/dotenv），exercises.json 作为静态资源由 CDN 提供，不占函数体积

---

## 环境变量表（backend/.env）

| 变量 | 默认 | 说明 |
|------|------|------|
| AI_PROVIDER | deepseek | 服务商标识，切换模型提供商 |
| AI_MODEL | deepseek-chat | 模型名（DeepSeek 现行对话模型） |
| AI_API_KEY | （必填） | 服务商 API Key，仅后端持有 |
| AI_BASE_URL | 空 | 自定义 OpenAI 兼容地址（deepseek 可留空） |
| PORT | 8642 | 服务端口 |

## 常见问题

| 现象 | 处理 |
|------|------|
| /api/health 返回 aiConfigured:false | backend/.env 未配置 AI_API_KEY |
| 页面能开但 AI 无响应 | 后端未启动 / 端口被占用（`Get-NetTCPConnection -LocalPort 8642` 查占用） |
| npm install 报 EPERM | 换独立缓存目录：`npm install --cache C:\Users\<user>\.workbuddy\npm-cache-fresh` |
| 修改后端代码不生效 | 重启 `node server.js` |
| 图片路径 404 | JSON 的 image/gif_url 字段**已含 images/ / videos/ 前缀**，拼接 src 时勿再加前缀 |

## 进阶：静态资源瘦身（可选）

GitHub Actions 工作流可在构建时对 `exercises.json` 做 gzip/brotli，并让 Nginx 或 Pages
以压缩传输（静态文件服务已配置 Content-Encoding 时，浏览器自动解压，无需改代码）。
