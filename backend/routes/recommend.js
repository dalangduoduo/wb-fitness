'use strict';

/**
 * POST /api/recommend-workout — 今天练什么
 * 输入: { profile, recentLogs? }
 * 输出: { recommendation: { title, reason, exercises: [{id,name,sets,reps,rest_seconds}] } }
 * AI 结合最近训练记录，均衡安排部位。
 */

const router = require('express').Router();
const ai = require('../services/aiProvider');
const exService = require('../services/exerciseService');
const prompts = require('../prompts/fitnessCoachPrompt');
const { ok, fail, badRequest, notConfigured } = require('./common');

const REC_SCHEMA = {
  title: '今日训练主题',
  reason: '一句话推荐理由',
  exercises: [{ id: '0001', name: 'Push Up', sets: 3, reps: 12, rest_seconds: 60 }]
};

router.post('/', async (req, res) => {
  try {
    const { profile, recentLogs } = req.body || {};
    if (!ai.isConfigured()) throw notConfigured();

    // 本地筛选精简（器械 + 目标）
    let pool = exService.filterByGoal(profile && profile.goal, profile);
    const equip = profile && Array.isArray(profile.equipment) ? profile.equipment : [];
    if (equip.length) {
      const fit = pool.filter((e) =>
        equip.some((x) => String(x).toLowerCase() === String(e.equipment).toLowerCase())
      );
      if (fit.length) pool = fit;
    }
    const slim = exService.slimForAI(pool, 25);

    const prompt = [
      '请结合用户画像与最近训练记录，推荐今天适合训练的部位与动作。',
      '用户画像: ' + JSON.stringify(profile || {}),
      '最近训练记录: ' + JSON.stringify((recentLogs || []).slice(0, 5)),
      '',
      '要求:',
      '- 只输出合法 JSON，不要多余文字。',
      '- 若最近两天连续练了同一部位，今天换其他部位，保持均衡。',
      '- exercises 2~4 个动作，id/name 必须逐字来自动作数据库。',
      '- 依据用户经验水平控制强度。',
      '',
      '严格按以下 JSON 结构输出:',
      JSON.stringify(REC_SCHEMA)
    ].join('\n');

    const raw = await ai.chatCompletion({
      messages: [
        { role: 'system', content: prompts.buildSystemPrompt(JSON.stringify(slim)) },
        { role: 'user', content: prompt }
      ],
      jsonMode: true,
      maxTokens: 1200,
      timeoutMs: 60000
    });

    let rec;
    try {
      rec = JSON.parse(raw);
    } catch (_) {
      const err = new Error('AI 返回非 JSON');
      err.code = 'AI_BAD_JSON';
      throw err;
    }
    if (!rec.exercises || !Array.isArray(rec.exercises)) {
      const err = new Error('AI 返回缺少 exercises');
      err.code = 'AI_BAD_JSON';
      throw err;
    }
    ok(res, { recommendation: rec });
  } catch (e) {
    fail(res, e);
  }
});

module.exports = router;
