'use strict';

/**
 * Vercel Serverless 入口 —— 导出 Express app 供 Vercel 调用。
 * 本地开发仍用 backend/server.js（npm start），这里仅用于 Vercel 部署。
 *
 * 数据加载采用「双通道」策略，保证 Vercel 上一定能读到 exercises.json：
 *   通道 1（fs）：本地/云服务器直接读文件；Vercel 若 includeFiles 生效则读 /var/task/data/exercises.json
 *   通道 2（HTTP 兜底）：fs 读不到时，fetch 同域 CDN 上静态托管的 /data/exercises.json，解析后注入
 * 静态资源（HTML/CSS/JS/images/videos/data）由 Vercel CDN 直接托管，不经过这个函数。
 */

const fs = require('fs');
const path = require('path');

// ---- 数据路径探测（fs 通道）----
if (!process.env.WB_DATA_PATH) {
  const candidates = [
    path.join(__dirname, '..', 'data', 'exercises.json'),   // 本地或 Vercel 项目根
    path.join('/var', 'task', 'data', 'exercises.json')       // Vercel lambda 根（includeFiles 打包位置）
  ];
  const found = candidates.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
  if (found) process.env.WB_DATA_PATH = found;
}

const exService = require('../backend/services/exerciseService.js');
const app = require('../backend/server.js');

/** 确保动作数据已加载：fs 优先，失败则 HTTP 拉 CDN 兜底 */
async function ensureData(host) {
  if (exService.hasData()) return;
  // 通道 1：fs（本地 / includeFiles 生效的 Vercel）
  try {
    exService.loadExercises();
    return;
  } catch (e) { /* 文件不存在，继续走通道 2 */ }

  // 通道 2：HTTP 拉同域 CDN 静态资源（Vercel 上 data/exercises.json 由静态托管）
  const baseHost = host || process.env.VERCEL_URL || 'localhost';
  const base = (String(baseHost).indexOf('http') === 0 ? baseHost : 'https://' + baseHost).replace(/\/+$/, '');
  const url = base + '/data/exercises.json';
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(45000) });
  } catch (e) {
    throw new Error('HTTP 拉取动作数据失败（网络错误）: ' + url + ' → ' + e.message);
  }
  if (!res.ok) {
    throw new Error('HTTP 拉取动作数据失败: ' + url + ' → HTTP ' + res.status);
  }
  exService.initFromText(await res.text());
}

/** Vercel handler：先确保数据加载完成，再交给 Express app 处理 */
module.exports = async function handler(req, res) {
  try {
    await ensureData(req && req.headers && req.headers.host);
    return app(req, res);
  } catch (e) {
    console.error('[vercel handler] 异常:', e && e.stack ? e.stack : e);
    if (res && typeof res.status === 'function' && typeof res.json === 'function') {
      return res.status(500).json({
        ok: false,
        code: 'HANDLER_ERROR',
        message: '服务暂时不可用，请稍后再试。',
        devMessage: String(e && (e.message || e))
      });
    }
    throw e;
  }
};

// 供测试与排查使用（Vercel 只调用默认导出，不影响生产）
module.exports.ensureData = ensureData;
module.exports.exService = exService;
