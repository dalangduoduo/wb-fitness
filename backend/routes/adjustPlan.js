'use strict';

/**
 * POST /api/adjust-plan — AI 调整训练计划
 * 输入: { profile?, currentPlan, minutes }
 *   currentPlan: { plan_name, goal, weekly_days, sessions:[...] }
 *   minutes: 20 | 30 | 45 | 60 | 90
 * 输出: { plan }（结构与当前计划一致）
 * 动作信息：仅把当前计划中出现的动作名对应的数据库条目发给 AI，不做全库扫描。
 */

const router = require('express').Router();
const ai = require('../services/aiProvider');
const exService = require('../services/exerciseService');
const prompts = require('../prompts/fitnessCoachPrompt');
const { ok, fail, badRequest, notConfigured } = require('./common');

router.post('/', async (req, res) => {
  try {
    const { profile, currentPlan, minutes } = req.body || {};
    if (!currentPlan || !Array.isArray(currentPlan.sessions)) {
      throw badRequest('缺少当前计划（currentPlan.sessions）');
    }
    const mins = Number(minutes);
    if (!mins || mins < 10 || mins > 180) throw badRequest('minutes 需为 10~180 之间的数字');
    if (!ai.isConfigured()) throw notConfigured();

    // 收集当前计划用到的动作名 → 查库取真实条目
    const names = new Set();
    (currentPlan.sessions || []).forEach((s) => {
      (s.exercises || []).forEach((e) => names.add(String(e.name).toLowerCase()));
    });
    const all = exService.getCached();
    const used = all.filter((e) => names.has(String(e.name).toLowerCase()));
    // 计划中的动作不足时，补随机动作供 AI 替换
    let backup = [];
    if (used.length < 10) {
      backup = exService.getRandom(10 - used.length, {}, all);
    }
    const slim = exService.slimForAI(used.concat(backup), 30);

    const prompt = [
      '请根据新的时间约束调整用户的训练计划。',
      '当前计划: ' + JSON.stringify(currentPlan),
      '新的时间约束: 每次训练 ' + mins + ' 分钟',
      '',
      '要求:',
      '- 只输出合法 JSON，结构必须与当前计划完全一致（plan_name/goal/weekly_days/sessions/day/title/exercises）。',
      '- 调整动作数量、组数、次数与休息时间，使单次训练总时长接近 ' + mins + ' 分钟。',
      '- 尽量保留原动作，名称必须逐字来自动作数据库；需要替换时用数据库内动作。',
      '- 若时长紧张，优先砍辅助动作、保留复合动作。',
      '',
      '严格输出 JSON:',
      JSON.stringify(currentPlan)
    ].join('\n');

    const raw = await ai.chatCompletion({
      messages: [
        { role: 'system', content: prompts.buildSystemPrompt(JSON.stringify(slim)) },
        { role: 'user', content: prompt }
      ],
      jsonMode: true,
      maxTokens: 2500,
      timeoutMs: 90000
    });

    let plan;
    try {
      plan = JSON.parse(raw);
    } catch (_) {
      const err = new Error('AI 返回非 JSON');
      err.code = 'AI_BAD_JSON';
      throw err;
    }
    if (!plan.sessions || !Array.isArray(plan.sessions)) {
      const err = new Error('AI 返回缺少 sessions');
      err.code = 'AI_BAD_JSON';
      throw err;
    }

    // 兜底：按 name 反查数据库，补 id、剔除编造动作（与 generatePlan 一致）
    const byName = new Map(exService.getCached().map((e) => [String(e.name).toLowerCase(), e]));
    plan.sessions = plan.sessions.map((s) => {
      if (!Array.isArray(s.exercises)) s.exercises = [];
      s.exercises = s.exercises
        .map((ex) => {
          if (!ex || !ex.name) return null;
          const found = byName.get(String(ex.name).toLowerCase());
          if (!found) return null; // 数据库不存在 → 剔除
          return Object.assign({}, ex, { id: found.id, name: found.name });
        })
        .filter(Boolean);
      return s.exercises.length > 0 ? s : null;
    }).filter(Boolean);

    ok(res, { plan });
  } catch (e) {
    fail(res, e);
  }
});

module.exports = router;
