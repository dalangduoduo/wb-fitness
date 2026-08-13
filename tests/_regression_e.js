/* 阶段11 回归：E 类 前后端筛选一致性 */
const fs = require('fs');
const vm = require('vm');

const ex = JSON.parse(fs.readFileSync('data/exercises.json', 'utf8'));

// ── 加载前端 WBService（vm 沙箱）──
const frontSrc = fs.readFileSync('js/exerciseService.js', 'utf8');
const ctx = {
  WBData: {
    getCached: () => ex,
    fetchExercises: () => Promise.resolve(ex),
    filterByCategory: (cat, list) => BE.filterByCategory(cat, list || ex),
    // 与后端 query.keyword 相同语义的搜索（name/equipment/body_part 包含）
    searchExercises: (kw, list) => {
      const src = list || ex;
      const k = String(kw || '').toLowerCase().trim();
      if (!k) return src.slice();
      return src.filter(e => (e.name || '').toLowerCase().indexOf(k) !== -1 ||
        (e.equipment || '').toLowerCase().indexOf(k) !== -1 ||
        (e.body_part || '').toLowerCase().indexOf(k) !== -1);
    },
    getRandomExercises: (n, pool) => {
      const p = (pool || ex).slice();
      for (let i = p.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [p[i], p[j]] = [p[j], p[i]];
      }
      return p.slice(0, n);
    },
    getExerciseById: (id) => ex.find(e => String(e.id) === String(id)) || null
  },
  console,
  window: {}
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(frontSrc, ctx);
const FE = ctx.window.WBService;

// ── 加载后端 exerciseService ──
const BE = require('../backend/services/exerciseService');

let pass = 0, fail = 0;
const eq = (name, a, b) => {
  const as = JSON.stringify(a.map(e => e.id));
  const bs = JSON.stringify(b.map(e => e.id));
  if (as === bs) { pass++; console.log('PASS', name, 'n=' + a.length); }
  else {
    fail++;
    console.log('FAIL', name, 'fe=' + a.length, 'be=' + b.length);
    console.log('  fe:', as.slice(0, 200));
    console.log('  be:', bs.slice(0, 200));
  }
};

// 1. filterByEquipment 单值
eq('E1 equipment 单值 dumbbell', FE.filterByEquipment('dumbbell', ex), BE.filterByEquipment('dumbbell', ex));
// 2. filterByEquipment 数组
eq('E2 equipment 数组', FE.filterByEquipment(['dumbbell', 'barbell'], ex), BE.filterByEquipment(['dumbbell', 'barbell'], ex));
// 3. filterByMuscle 精确
eq('E3 muscle 精确 pectorals', FE.filterByMuscle('pectorals', ex), BE.filterByMuscle('pectorals', ex));
// 4. filterByMuscle 模糊（中文映射）
eq('E4 muscle 模糊 chest', FE.filterByMuscle('chest', ex), BE.filterByMuscle('chest', ex));
// 5. filterByBodyPart 单值
eq('E5 bodyPart 单值 chest', FE.filterByBodyPart('chest', ex), BE.filterByBodyPart('chest', ex));
// 6. filterByBodyPart 数组（腿=upper+lower）
eq('E6 bodyPart 数组 legs', FE.filterByBodyPart(['upper legs', 'lower legs'], ex), BE.filterByBodyPart(['upper legs', 'lower legs'], ex));
// 7. query 组合
eq('E7 query 组合', FE.query({ category: 'strength', equipment: 'dumbbell', bodyPart: 'chest' }, ex), BE.query({ category: 'strength', equipment: 'dumbbell', bodyPart: 'chest' }, ex));
// 8. 关键字搜索（前端 search ↔ 后端 query.keyword，语义对齐）
eq('E8 关键字 bench', FE.search('bench', ex), BE.query({ keyword: 'bench' }, ex));
// 9. slimForAI 输出字段统一
{
  const feSlim = FE.slimForAI(FE.filterByEquipment('dumbbell', ex).slice(0, 10), 10);
  const beSlim = BE.slimForAI(BE.filterByEquipment('dumbbell', ex).slice(0, 10), 10);
  const feKeys = Object.keys(feSlim[0]).sort().join(',');
  const beKeys = Object.keys(beSlim[0]).sort().join(',');
  if (feKeys === beKeys && feKeys === 'body_part,equipment,id,level,muscle_group,name,target') {
    pass++; console.log('PASS E9 slimForAI 字段统一', feKeys);
  } else { fail++; console.log('FAIL E9 slimForAI 字段', feKeys, 'vs', beKeys); }
}
// 10. getRandom 数量
{
  const r1 = FE.getRandom(7, {}, ex);
  const r2 = BE.getRandom(7, {}, ex);
  if (r1.length === 7 && r2.length === 7) { pass++; console.log('PASS E10 getRandom 7'); }
  else { fail++; console.log('FAIL E10 getRandom', r1.length, r2.length); }
}
// 11. estimateLevel 规则
{
  const feLv = FE.estimateLevel(ex[0]);
  const beLv = BE.estimateLevel(ex[0]);
  if (feLv === beLv) { pass++; console.log('PASS E11 estimateLevel', feLv); }
  else { fail++; console.log('FAIL E11 estimateLevel', feLv, beLv); }
}

console.log('---');
console.log('E 类结果:', pass, 'PASS /', fail, 'FAIL');
process.exit(fail ? 1 : 0);
