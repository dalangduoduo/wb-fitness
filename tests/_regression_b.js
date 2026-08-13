/* 阶段11 回归：B 类 AI API 真实调用 */
const fs = require('fs');
const BASE = 'http://localhost:8642';

function post(path, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const http = require('http');
    const data = JSON.stringify(body);
    const req = http.request(new URL(BASE + path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
      timeout: timeoutMs || 120000
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(new Error('bad json: ' + d.slice(0, 200))); }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

const ex = JSON.parse(fs.readFileSync('data/exercises.json', 'utf8'));
const byId = new Map(ex.map(e => [String(e.id), e]));

(async () => {
  let pass = 0, fail = 0;
  const check = (name, cond, extra) => {
    if (cond) { pass++; console.log('PASS', name, extra || ''); }
    else { fail++; console.log('FAIL', name, extra || ''); }
  };

  // B2 chat
  const chat = await post('/api/chat', {
    message: '今天练什么？',
    profile: { nickname: '小健', goal: 'muscle', daysPerWeek: 3, equipment: ['dumbbell', 'body weight'] },
    recentLogs: []
  });
  check('B2 chat ok', chat.ok === true);
  check('B2 reply 自然文本', chat.ok && typeof chat.reply === 'string' && chat.reply.length > 50 && chat.reply.indexOf('```') === -1, 'len=' + (chat.ok ? chat.reply.length : 0));
  const chatEx = chat.exercises || [];
  check('B2 exercises 可反查', chatEx.length >= 1 && chatEx.length <= 6 && chatEx.every(e => byId.has(String(e.id))), 'n=' + chatEx.length);

  // B3 generate-plan（前端表单命名验证归一化）
  const gp = await post('/api/generate-plan', {
    profile: { nickname: '回归用户', gender: 'male', age: 28, height: 175, weight: 70, goal: 'muscle', experience: 'intermediate', daysPerWeek: 3, minutesPerSession: 45, place: 'gym', equipment: ['body weight', 'dumbbell', 'barbell'], limitations: '' }
  });
  check('B3 generate-plan ok', gp.ok === true);
  let total = 0, badId = 0, fakeNames = [];
  if (gp.ok && gp.plan) {
    const plan = gp.plan;
    check('B3 结构完整', plan.plan_name && plan.goal && plan.weekly_days && Array.isArray(plan.sessions) && plan.sessions.length >= 2, 'sessions=' + (plan.sessions || []).length);
    plan.sessions.forEach(s => (s.exercises || []).forEach(e => {
      total++;
      if (!e.id || !byId.has(String(e.id))) { badId++; fakeNames.push(e.name); }
    }));
    check('B3 动作全带真实 id', badId === 0 && total >= 6, 'total=' + total + ' bad=' + badId);
  }

  // B4 adjust-plan（用刚才生成的计划调整时长）
  if (gp.ok && gp.plan) {
    const adj = await post('/api/adjust-plan', {
      currentPlan: gp.plan, minutes: 30
    });
    check('B4 adjust ok', adj.ok === true);
    let aTotal = 0, aBad = 0;
    if (adj.ok && adj.plan) {
      adj.plan.sessions.forEach(s => (s.exercises || []).forEach(e => {
        aTotal++;
        if (!e.id || !byId.has(String(e.id))) aBad++;
      }));
      check('B4 调整后动作真实', aBad === 0 && aTotal >= 4, 'total=' + aTotal + ' bad=' + aBad);
    }
  }

  console.log('---');
  console.log('B 类结果:', pass, 'PASS /', fail, 'FAIL');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR:', e.message); process.exit(1); });
