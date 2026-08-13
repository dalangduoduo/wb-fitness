/* 阶段11 回归：C 类核心流程 + D 类错误兜底 */
const fs = require('fs');
const vm = require('vm');

const ex = JSON.parse(fs.readFileSync('data/exercises.json', 'utf8'));
const byId = new Map(ex.map(e => [String(e.id), e]));

let pass = 0, fail = 0;
const check = (name, cond, extra) => {
  if (cond) { pass++; console.log('PASS', name, extra || ''); }
  else { fail++; console.log('FAIL', name, extra || ''); }
};

// 提取 HTML 内联函数（花括号配平，支持任意缩进）
function extractFunc(html, fnName) {
  const lines = html.split('\n');
  const startRe = new RegExp('function\\s+' + fnName + '\\s*\\(');
  let i = lines.findIndex(l => startRe.test(l));
  if (i === -1) return null;
  // 从该行到第一个 { 开始配平
  let depth = 0, started = false, out = [];
  for (; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    for (const ch of line) {
      if (ch === '{') { depth++; started = true; }
      else if (ch === '}') { depth--; }
    }
    if (started && depth === 0) break;
  }
  return out.join('\n');
}

/* ── C2 计划渲染 exerciseRowHtml ── */
const planHtml = fs.readFileSync('plan.html', 'utf8');
const rowFn = extractFunc(planHtml, 'exerciseRowHtml');
check('C2 提取 exerciseRowHtml', !!rowFn);
if (rowFn) {
  const plan = { sessions: [{ day: 1, title: '胸肩日', exercises: [
    { name: 'Bench Press', id: '1254', sets: 4, reps: 10, rest_seconds: 90 }
  ] }] };
  const ctx = {
    exMap: Object.fromEntries(ex.map(e => [String(e.id), e])),
    plan,
    WBData: { bodyPartZh: x => '[' + x + ']', targetZh: x => '[' + x + ']', equipmentZh: x => '[' + x + ']' },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(rowFn + '; this.__row = exerciseRowHtml(plan.sessions[0].exercises[0], 0);', ctx);
  const row = ctx.__row || '';
  check('C2 动作行含 id', /data-id="1254"/.test(row));
  check('C2 动作行含图片', /<img class="plan-img" src="images\//.test(row));
  check('C2 动作行含组次', /4\s*×\s*10/.test(row) || /×/.test(row));
  check('C2 动作反查中文部位', /\[chest\]/.test(row));
}

/* ── C4 打卡防重 isSessionDone ── */
const doneFn = extractFunc(planHtml, 'isSessionDone');
check('C4 提取 isSessionDone', !!doneFn);
if (doneFn) {
  const iso = new Date().toISOString().slice(0, 10);
  const plan = { generated_at: 'plan-abc', sessions: [{ day: 1, title: '胸肩日', exercises: [] }] };
  const ctx1 = {
    plan,
    WBStore: { getLogs: () => [{ date: iso + 'T08:00:00.000Z', plan_id: 'plan-abc', session_title: '胸肩日' }] },
    console
  };
  vm.createContext(ctx1);
  vm.runInContext(doneFn + '; this.__d1 = isSessionDone(plan, plan.sessions[0], 0);', ctx1);
  check('C4 今日已打卡=true', ctx1.__d1 === true);

  const ctx2 = { plan, WBStore: { getLogs: () => [] }, console };
  vm.createContext(ctx2);
  vm.runInContext(doneFn + '; this.__d2 = isSessionDone(plan, plan.sessions[0], 0);', ctx2);
  check('C4 未打卡=false', ctx2.__d2 === false);
}

/* ── C3 今日训练联动 nextSessionFromPlan ── */
const idxHtml = fs.readFileSync('index.html', 'utf8');
const nextFn = extractFunc(idxHtml, 'nextSessionFromPlan');
check('C3 提取 nextSessionFromPlan', !!nextFn);
if (nextFn) {
  const plan = { generated_at: 'plan-abc', sessions: [
    { day: 1, title: '胸肩日', exercises: [{ id: '1254', _sets: 4 }] },
    { day: 2, title: '背日', exercises: [{ id: '0024' }] },
    { day: 3, title: '腿日', exercises: [{ id: '0030' }] }
  ] };
  const iso = new Date().toISOString().slice(0, 10);
  // 场景1：无打卡 → DAY1
  let c1 = { plan, WBStore: { getLogs: () => [] }, console };
  vm.createContext(c1);
  vm.runInContext(nextFn + '; this.__r = nextSessionFromPlan(plan, WBStore.getLogs());', c1);
  check('C3 无打卡→DAY1', c1.__r && c1.__r.session.day === 1, 'day=' + (c1.__r && c1.__r.session.day));

  // 场景2：DAY1 已打卡 → DAY2
  let c2 = { plan, WBStore: { getLogs: () => [{ date: iso + 'T08:00:00.000Z', plan_id: 'plan-abc', session_title: '胸肩日' }] }, console };
  vm.createContext(c2);
  vm.runInContext(nextFn + '; this.__r = nextSessionFromPlan(plan, WBStore.getLogs());', c2);
  check('C3 DAY1已打卡→DAY2', c2.__r && c2.__r.session.day === 2, 'day=' + (c2.__r && c2.__r.session.day));

  // 场景3：全部打卡 → doneAll
  let c3 = { plan, WBStore: { getLogs: () => [
    { date: iso + 'T08:00:00.000Z', plan_id: 'plan-abc', session_title: '胸肩日' },
    { date: iso + 'T08:00:00.000Z', plan_id: 'plan-abc', session_title: '背日' },
    { date: iso + 'T08:00:00.000Z', plan_id: 'plan-abc', session_title: '腿日' }
  ] }, console };
  vm.createContext(c3);
  vm.runInContext(nextFn + '; this.__r = nextSessionFromPlan(plan, WBStore.getLogs());', c3);
  check('C3 全完成→doneAll', c3.__r && c3.__r.doneAll === true);
}

/* ── C1/C5/C6 前端接线存在性 ── */
check('C1 coach 调 generatePlan', /generatePlan/.test(fs.readFileSync('coach.html', 'utf8')));
check('C5 plan 调 adjustPlan', /adjustPlan/.test(planHtml));
check('C6 chat 调 /api/chat', /WBApi\.chat|api\.chat/.test(fs.readFileSync('chat.html', 'utf8')));

/* ── D 类错误兜底 ── */
check('D1 chat 离线降级', /离线模式|offline/i.test(fs.readFileSync('chat.html', 'utf8')));
check('D1 coach 失败仅存画像', /降级|保存画像/.test(fs.readFileSync('coach.html', 'utf8')));
check('D2 AI_BAD_JSON 处理', /AI_BAD_JSON/.test(fs.readFileSync('backend/routes/common.js', 'utf8')) || /AI_BAD_JSON/.test(fs.readFileSync('backend/routes/generatePlan.js', 'utf8')));
check('D3 编造动作剔除', /byName/.test(fs.readFileSync('backend/routes/generatePlan.js', 'utf8')) && /byName/.test(fs.readFileSync('backend/routes/adjustPlan.js', 'utf8')));
check('D4 友好错误不泄Key', fs.readFileSync('backend/routes/common.js', 'utf8').indexOf('sk-') === -1 && /AI 教练暂时无法连接/.test(fs.readFileSync('backend/routes/common.js', 'utf8')));
check('D5 清空收藏 confirm', /confirm/.test(fs.readFileSync('favorites.html', 'utf8')));

console.log('---');
console.log('C+D 类结果:', pass, 'PASS /', fail, 'FAIL');
process.exit(fail ? 1 : 0);
