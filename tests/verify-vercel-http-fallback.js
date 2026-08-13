'use strict';
// 模拟 Vercel 环境：强制 WB_DATA_PATH 指向不存在的文件（fs 通道必失败）
// → 验证 api/index.js 的 HTTP 兜底通道能否从同域拉取数据
const path = require('path');
const ROOT = path.join(__dirname, '..');
process.env.WB_DATA_PATH = 'C:/nonexistent/exercises.json';

const handler = require(path.join(ROOT, 'api', 'index.js'));
const exService = require(path.join(ROOT, 'backend', 'services', 'exerciseService.js'));

(async () => {
  console.log('=== HTTP 兜底通道测试（模拟 Vercel：fs 通道强制失败）===');
  await handler.ensureData('http://127.0.0.1:8643');
  console.log('数据是否加载:', exService.hasData());
  console.log('数据来源:', exService.getSource());
  const n = exService.getCached().length;
  console.log('动作条数:', n);
  console.log('首条动作:', exService.getCached()[0] && exService.getCached()[0].name);
  if (!exService.hasData() || n !== 1324) {
    console.error('✗ 测试失败：数据未完整加载');
    process.exit(1);
  }
  console.log('✓ HTTP 兜底通道验证通过');
})().catch((e) => {
  console.error('✗ 测试失败:', e.message);
  process.exit(1);
});
