'use strict';

/**
 * POST /api/chat — AI 对话
 * 输入: { message, profile?, recentLogs?, context? }
 * 输出: { reply }
 * 本地先按画像筛出精简动作库（≤30 条），与画像/最近训练一起注入上下文，控制 token。
 */

const router = require('express').Router();
const ai = require('../services/aiProvider');
const exService = require('../services/exerciseService');
const prompts = require('../prompts/fitnessCoachPrompt');
const { ok, fail, badRequest, notConfigured } = require('./common');

router.post('/', async (req, res) => {
  try {
    const { message, profile, recentLogs, context } = req.body || {};
    if (!message || !String(message).trim()) throw badRequest('消息不能为空');
    if (!ai.isConfigured()) throw notConfigured();

    // 1. 本地筛选精简动作（器械 + 目标）
    let pool = exService.filterByGoal(profile && profile.goal, profile);
    const equip = profile && Array.isArray(profile.equipment) ? profile.equipment : [];
    if (equip.length) {
      const fit = pool.filter((e) =>
        equip.some((x) => String(x).toLowerCase() === String(e.equipment).toLowerCase())
      );
      if (fit.length) pool = fit;
    }
    const slim = exService.slimForAI(pool, 30);

    // 2. 组装上下文
    const ctxLines = [];
    if (profile) ctxLines.push('用户画像: ' + JSON.stringify(profile));
    if (recentLogs && recentLogs.length) ctxLines.push('最近训练记录: ' + JSON.stringify(recentLogs.slice(0, 5)));
    if (context && context.length) ctxLines.push('对话历史: ' + JSON.stringify(context.slice(-6)));

    const messages = [
      { role: 'system', content: prompts.buildSystemPrompt(JSON.stringify(slim)) }
    ];
    if (ctxLines.length) {
      messages.push({
        role: 'user',
        content: '（以下是用户背景信息，仅作参考，请勿直接复述）\n' + ctxLines.join('\n')
      });
    }
    messages.push({ role: 'user', content: String(message) + '\n\n（请用自然的中文对话直接回答，不要输出 JSON，不要使用任何 Markdown 代码块。）' });

    // 3. 调 AI
    const reply = await ai.chatCompletion({ messages, maxTokens: 900 });

    // 4. 从回复中提取真实动作（供前端渲染卡片，点击进详情）
    const mentioned = [];
    const lowerReply = String(reply).toLowerCase();
    exService.getCached().forEach((e) => {
      if (mentioned.length >= 6) return;
      const n = String(e.name).toLowerCase();
      if (n.length >= 3 && lowerReply.indexOf(n) !== -1) {
        mentioned.push({
          id: e.id, name: e.name, body_part: e.body_part,
          equipment: e.equipment, target: e.target, image: e.image
        });
      }
    });

    ok(res, { reply, exercises: mentioned });
  } catch (e) {
    fail(res, e);
  }
});

module.exports = router;
