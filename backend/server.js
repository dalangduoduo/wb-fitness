'use strict';

/**
 * 我AI健身 · AI 健身教练后端入口
 * Express 同时承担：静态托管前端（项目根目录）+ /api 路由。
 * API Key 只从 backend/.env 读取，绝不进入前端代码。
 */

const path = require('path');

// 先加载环境变量（.env 已被 .gitignore 保护）
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');

const ai = require('./services/aiProvider');
const exService = require('./services/exerciseService');

const app = express();
const PORT = Number(process.env.PORT || 8642);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ── 安全：屏蔽 backend 目录（含 .env / node_modules，绝不可被静态访问）──
app.use('/backend', (req, res) => res.status(404).json({ ok: false, message: 'Not found' }));

// ── 健康检查 ──
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    name: '我AI健身后端',
    version: require('./package.json').version,
    aiConfigured: ai.isConfigured(),
    provider: process.env.AI_PROVIDER || 'deepseek',
    model: process.env.AI_MODEL || 'deepseek-chat',
    exercises: exService.getCached().length,
    time: new Date().toISOString()
  });
});

// ── API 路由 ──
app.use('/api/chat', require('./routes/chat'));
app.use('/api/generate-plan', require('./routes/generatePlan'));
app.use('/api/recommend-workout', require('./routes/recommend'));
app.use('/api/adjust-plan', require('./routes/adjustPlan'));

// ── 静态托管前端（在 API 之后；忽略点文件）──
const ROOT = path.join(__dirname, '..');
app.use(
  express.static(ROOT, {
    dotfiles: 'ignore',
    index: ['index.html'],
    extensions: ['html']
  })
);

// 兜底 404
app.use((req, res) => res.status(404).json({ ok: false, message: 'Not found' }));

// 统一错误处理
app.use((err, req, res, next) => {
  console.error('[server error]', err.message);
  res.status(500).json({ ok: false, code: 'INTERNAL', message: '服务器内部错误，请稍后再试。' });
});

// 导出 app 供 Vercel Serverless 复用（被 require 时不启动监听）
module.exports = app;

// 仅当直接运行（node server.js）时启动监听，Vercel 环境下被 require 不监听
if (require.main === module) {
  app.listen(PORT, () => {
  console.log('┌──────────────────────────────────────────────┐');
  console.log('│  我AI健身 · AI 教练后端已启动                │');
  console.log('└──────────────────────────────────────────────┘');
  console.log('  ➜ 本地访问:  http://127.0.0.1:' + PORT);
  console.log('  ➜ 健康检查:  http://127.0.0.1:' + PORT + '/api/health');
  console.log('  ➜ AI 服务商: ' + (process.env.AI_PROVIDER || 'deepseek') + ' / ' + (process.env.AI_MODEL || 'deepseek-chat'));
  console.log('  ➜ API Key:   ' + (ai.isConfigured() ? '已配置 ✓' : '未配置（AI 功能走本地规则兜底）'));
  console.log('  ➜ 动作数据:  ' + exService.getCached().length + ' 条已加载');
  });
}
