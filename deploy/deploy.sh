#!/usr/bin/env bash
# ============================================================
# 我AI健身 · 服务器一键部署脚本（Ubuntu/Debian/CentOS 通用）
# 用法：
#   1) 把整个项目上传到服务器任意目录（含 backend/）
#   2) 在项目根目录执行：  bash deploy/deploy.sh
#   3) 首次运行会生成 backend/.env，填好 AI_API_KEY 后重跑一次
# 功能：检查 Node → 装依赖 → 配 .env → pm2 常驻 + 开机自启 → 健康检查
# ============================================================
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
say()  { echo -e "${GREEN}==>${NC} $1"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }
fail() { echo -e "${RED}✗ $1${NC}"; exit 1; }

# 定位项目根目录（脚本位于 根/deploy/deploy.sh）
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

say "[1/6] 检查 Node.js 环境"
if ! command -v node >/dev/null 2>&1; then
  warn "未检测到 Node.js，正在安装 Node 20 LTS ..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
  elif command -v yum >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
    yum install -y nodejs
  else
    fail "无法自动安装 Node，请手动安装 Node >= 18 后重试"
  fi
fi
NODE_MAJOR="$(node -v | sed 's/v\([0-9]*\).*/\1/')"
[ "$NODE_MAJOR" -ge 18 ] || fail "Node 版本过低（$(node -v)），请升级到 >= 18"
say "Node $(node -v) ✓   npm $(npm -v)"

say "[2/6] 安装后端依赖"
cd "$ROOT/backend"
if [ ! -d node_modules ]; then
  npm install --production --no-audit --no-fund
else
  say "node_modules 已存在，跳过安装"
fi

say "[3/6] 配置 backend/.env"
if [ ! -f .env ]; then
  cp .env.example .env
  warn "已生成 backend/.env（示例 Key），请先编辑填入真实值："
  warn "    nano $ROOT/backend/.env"
  warn "    AI_API_KEY=sk-xxxx    （platform.deepseek.com 获取）"
  fail "填好后重新执行： bash deploy/deploy.sh"
fi
if grep -q "your_api_key_here" .env; then
  warn "backend/.env 仍是示例 Key，请填入真实 AI_API_KEY 后重跑："
  warn "    nano $ROOT/backend/.env"
  exit 1
fi
say ".env 已就绪 ✓"

say "[4/6] pm2 常驻 + 开机自启"
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi
pm2 delete wb-fitness >/dev/null 2>&1 || true
pm2 start server.js --name wb-fitness
pm2 save
warn "如需开机自启，执行下面这条（root 用户可省略 sudo）："
warn "    $(pm2 startup | grep -E 'sudo|su -' | tail -1)"

say "[5/6] 健康检查"
sleep 1
HEALTH="$(curl -s http://127.0.0.1:8642/api/health || true)"
if echo "$HEALTH" | grep -q '"ok":true'; then
  say "后端启动成功 ✓  AI 已配置: $(echo "$HEALTH" | grep -o '"aiConfigured":[a-z]*')"
else
  warn "健康检查未通过，输出：$HEALTH"
  warn "查看日志： pm2 logs wb-fitness"
fi

say "[6/6] 部署完成！"
IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo ""
echo "  ┌──────────────────────────────────────────────┐"
echo "  │  我AI健身已上线                              │"
echo "  └──────────────────────────────────────────────┘"
echo "  本机验证 :  curl http://127.0.0.1:8642/api/health"
echo "  公网访问 :  http://${IP:-<服务器公网IP>}:8642"
echo ""
echo "  下一步（重要）："
echo "   1) 云厂商控制台 → 安全组/防火墙 → 放行 TCP 8642 端口"
echo "   2) 想用 80/443 + HTTPS，参考 deploy/nginx-wb-fitness.conf"
echo "   3) 之后每次更新代码：重新上传后执行 pm2 restart wb-fitness"
