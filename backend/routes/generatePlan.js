'use strict';

/**
 * POST /api/generate-plan — AI 生成个性化周计划
 * 输入: { profile }
 * 输出: { plan: { plan_name, goal, weekly_days, sessions: [...] } }
 * 相同画像 10 分钟内命中缓存，不重复调 AI。
 */

const router = require('express').Router();
const ai = require('../services/aiProvider');
const exService = require('../services/exerciseService');
const prompts = require('../prompts/fitnessCoachPrompt');
const cache = require('../services/cache');
const { ok, fail, badRequest, notConfigured } = require('./common');

/** 计划 JSON schema（写入 user prompt，要求 AI 严格遵循） */
const PLAN_SCHEMA = {
  plan_name: '计划名称',
  goal: '增肌/减脂/塑形/体能/健康',
  weekly_days: 3,
  sessions: [
    {
      day: 1,
      title: '胸部 + 三头',
      exercises: [{ id: '0289', name: 'Dumbbell Bench Press', sets: 3, reps: 12, rest_seconds: 60 }]
    }
  ]
};

router.post('/', async (req, res) => {
  try {
    const src = (req.body && req.body.profile) || {};

    // 字段归一化：兼容前端两套命名（minutesPerSession↔sessionTime, experience↔level）
    const profile = Object.assign({}, src);
    if (!profile.sessionTime && profile.minutesPerSession) {
      profile.sessionTime = profile.minutesPerSession;
    }
    if (!profile.level && profile.experience) {
      profile.level = profile.experience;
    }
    if (!profile.daysPerWeek && profile.days) profile.daysPerWeek = profile.days;

    if (!profile.goal || !profile.daysPerWeek) {
      throw badRequest('缺少画像信息（goal / daysPerWeek）');
    }
    if (!ai.isConfigured()) throw notConfigured();

    // 缓存：相同画像参数复用
    const key = cache.cacheKey('plan', {
      goal: profile.goal,
      days: profile.daysPerWeek,
      minutes: profile.sessionTime,
      level: profile.level,
      equip: profile.equipment
    });
    const hit = cache.get(key);
    if (hit) return ok(res, { plan: hit, cached: true });

    // 本地筛选 + 精简（只送 ≤30 条）
    const pool = exService.filterByGoal(profile.goal, profile);
    const slim = exService.slimForAI(pool, 30);

    const prompt = [
      '请为以下用户生成一份个性化每周训练计划。',
      '用户画像: ' + JSON.stringify(profile),
      '',
      '要求:',
      '- 只输出合法 JSON，不要任何多余文字或 Markdown 代码块。',
      '- 动作 name 必须逐字来自动作数据库，禁止编造。',
      '- 每个动作必须携带动作数据库中的真实 id（在下方动作列表中可查到）。',
      '- 训练天数严格等于 ' + profile.daysPerWeek + ' 天，其余为休息日。',
      '- 每次训练时长约 ' + (profile.sessionTime || 60) + ' 分钟，动作数量与组数需匹配该时长。',
      '- 依据用户经验水平（' + (profile.level || '新手') + '）控制强度。',
      '',
      '严格按以下 JSON 结构输出:',
      JSON.stringify(PLAN_SCHEMA)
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

    // 兜底：按 name 反查数据库，补 id、剔除编造动作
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

    cache.set(key, plan);
    ok(res, { plan });
  } catch (e) {
    fail(res, e);
  }
});

module.exports = router;
module.exports.PLAN_SCHEMA = PLAN_SCHEMA;
