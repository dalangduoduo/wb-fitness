'use strict';

/**
 * 后端动作筛选服务（Node 版）
 * 与前端 js/exerciseService.js 逻辑对应，供路由层使用。
 * 数据源：../data/exercises.json（与原文件同一份，不复制）
 */

const path = require('path');
const fs = require('fs');

const DATA_PATH = process.env.WB_DATA_PATH
  || path.join(__dirname, '..', '..', 'data', 'exercises.json');

/** 6 大分类 → body_part 映射（与前端一致） */
const CATEGORIES = [
  { id: 'chest',     label: '胸部', parts: ['chest'] },
  { id: 'back',      label: '背部', parts: ['back'] },
  { id: 'shoulders', label: '肩部', parts: ['shoulders'] },
  { id: 'legs',      label: '腿部', parts: ['upper legs', 'lower legs'] },
  { id: 'abs',       label: '腹肌', parts: ['waist'] },
  { id: 'arms',      label: '手臂', parts: ['upper arms', 'lower arms'] }
];

let _cache = null;
let _source = null; // 'fs' | 'http' | null

/** 加载动作数据（内存缓存，仅一次；fs 通道） */
function loadExercises() {
  if (_cache) return _cache;
  if (!fs.existsSync(DATA_PATH)) {
    throw new Error('找不到动作数据库: ' + DATA_PATH);
  }
  _cache = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  _source = 'fs';
  return _cache;
}

/**
 * 通过外部文本注入数据（Vercel Serverless 兜底：fs 读不到时
 * 由入口 fetch 同域 CDN 静态资源，解析后注入）
 */
function initFromText(jsonText) {
  _cache = JSON.parse(jsonText);
  _source = 'http';
  return _cache;
}

/** 数据是否已加载（供入口判断是否需要兜底拉取） */
function hasData() {
  return !!_cache;
}

/** 数据来源：'fs'（本地/云服务器）| 'http'（Vercel CDN 兜底）| null（未加载） */
function getSource() {
  return _source;
}

function getCached() {
  return _cache || loadExercises();
}

function filterByCategory(cat, list) {
  const base = list || loadExercises();
  const c = CATEGORIES.find((x) => x.id === cat);
  if (!c || cat === 'all') return base.slice();
  return base.filter((e) => c.parts.indexOf(e.body_part) !== -1);
}

function filterByEquipment(equipment, list) {
  const base = list || loadExercises();
  if (!equipment) return base.slice();
  const eqs = Array.isArray(equipment) ? equipment : [equipment];
  const kws = eqs.map(String).map((s) => s.toLowerCase().trim()).filter(Boolean);
  if (!kws.length || kws.indexOf('any') !== -1 || kws.indexOf('all') !== -1) return base.slice();
  return base.filter((e) => kws.indexOf(String(e.equipment).toLowerCase()) !== -1);
}

function filterByMuscle(muscle, list) {
  const base = list || loadExercises();
  if (!muscle) return base.slice();
  const muscles = Array.isArray(muscle) ? muscle : [muscle];
  const kws = muscles.map(String).map((s) => s.toLowerCase().trim()).filter(Boolean);
  if (!kws.length) return base.slice();
  return base.filter((e) => {
    const fields = [e.target, e.muscle_group, (e.secondary_muscles || []).join(' ')].join(' ').toLowerCase();
    return kws.some((kw) => fields.indexOf(kw) !== -1);
  });
}

function filterByBodyPart(bodyPart, list) {
  const base = list || loadExercises();
  if (!bodyPart) return base.slice();
  const parts = Array.isArray(bodyPart) ? bodyPart : [bodyPart];
  return base.filter((e) => parts.indexOf(e.body_part) !== -1);
}

/**
 * 组合查询
 * @param {Object} q - { category, equipment, muscle, bodyPart, keyword }
 * @param {Array} [list]
 */
function query(q, list) {
  let out = (list || loadExercises()).slice();
  if (q) {
    if (q.category) out = filterByCategory(q.category, out);
    if (q.equipment) out = filterByEquipment(q.equipment, out);
    if (q.bodyPart) out = filterByBodyPart(q.bodyPart, out);
    if (q.muscle) out = filterByMuscle(q.muscle, out);
    if (q.keyword) {
      const kw = String(q.keyword).toLowerCase().trim();
      if (kw) {
        out = out.filter(
          (e) =>
            (e.name || '').toLowerCase().indexOf(kw) !== -1 ||
            (e.equipment || '').toLowerCase().indexOf(kw) !== -1 ||
            (e.body_part || '').toLowerCase().indexOf(kw) !== -1
        );
      }
    }
  }
  return out;
}

/** 按训练目标粗筛（增肌/减脂/塑形/体能/健康） */
function filterByGoal(goal, profile, list) {
  const base = list || loadExercises();
  const g = String(goal || '').toLowerCase();
  const equip = (profile && profile.equipment) || [];

  let out = base.slice();
  // 器械过滤：画像声明了器械集合，则优先保留可用器械动作（徒手恒可用）
  if (Array.isArray(equip) && equip.length) {
    const hasBodyWeight = equip.indexOf('body weight') !== -1 || equip.indexOf('徒手') !== -1;
    out = out.filter((e) => {
      const eq = String(e.equipment).toLowerCase();
      if (eq === 'body weight') return true; // 徒手动作永远可选
      return equip.some((x) => String(x).toLowerCase() === eq);
    });
    if (!out.length) out = base.slice(); // 过滤过头则回退全量
  }

  // 目标倾向：增肌/塑形多选复合+孤立；减脂保留全身/有氧倾向
  if (g === 'fat_loss' || g === 'cardio') {
    const pref = out.filter((e) => e.body_part === 'cardio' || e.body_part === 'waist');
    if (pref.length) out = pref.concat(out.filter((e) => pref.indexOf(e) === -1));
  }
  return out;
}

/** 难度推断（数据无 level 字段）：徒手=入门；大器械复合=进阶；其余=中级 */
function estimateLevel(ex) {
  const eq = String(ex.equipment || '').toLowerCase();
  const name = String(ex.name || '').toLowerCase();
  if (eq === 'body weight') return 'beginner';
  if (eq === 'barbell' || eq === 'smith machine' || /deadlift|snatch|clean|jerk/i.test(name)) {
    return 'advanced';
  }
  return 'intermediate';
}

/** 精简字段：只保留送 AI 所需字段，控制 token 成本 */
const SLIM_KEYS = ['id', 'name', 'body_part', 'equipment', 'target', 'muscle_group'];

function slimForAI(list, max) {
  const n = Math.min(max || 30, list.length);
  return list.slice(0, n).map((e) => {
    const slim = {};
    SLIM_KEYS.forEach((k) => { slim[k] = e[k]; });
    slim.level = estimateLevel(e);
    return slim;
  });
}

/** 随机取 n 条（可带前置筛选结果） */
function getRandom(n, filter, list) {
  const pool = query(filter, list);
  const arr = pool.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(n, arr.length));
}

function getById(id) {
  return loadExercises().find((e) => e.id === String(id)) || null;
}

module.exports = {
  CATEGORIES,
  loadExercises,
  initFromText,
  hasData,
  getSource,
  getCached,
  filterByCategory,
  filterByEquipment,
  filterByMuscle,
  filterByBodyPart,
  query,
  filterByGoal,
  estimateLevel,
  slimForAI,
  getRandom,
  getById
};
