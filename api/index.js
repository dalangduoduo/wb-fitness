'use strict';

/**
 * Vercel Serverless 入口 —— 导出 Express app 供 Vercel 调用。
 * 本地开发仍用 backend/server.js（npm start），这里仅用于 Vercel 部署。
 *
 * 关键差异：Vercel 函数运行在独立环境，文件系统路径与本地不同，
 * 通过设置 WB_DATA_PATH 环境变量让 exerciseService 找到 exercises.json。
 * 静态资源（HTML/CSS/JS/images/videos/data）由 Vercel CDN 直接托管，
 * 不经过这个函数。
 */

// Vercel 部署时静态文件在 /var/task/ 下，data/exercises.json 相对项目根
// 本地则相对 backend/../data
if (!process.env.WB_DATA_PATH) {
  const path = require('path');
  // 尝试两种可能的位置（Vercel 部署目录 / 本地开发）
  const candidates = [
    path.join(__dirname, '..', 'data', 'exercises.json'),   // 本地或 Vercel 项目根
    path.join('/var', 'task', 'data', 'exercises.json')       // Vercel lambda 根
  ];
  const fs = require('fs');
  const found = candidates.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
  if (found) process.env.WB_DATA_PATH = found;
}

module.exports = require('../backend/server.js');
