'use strict';

/**
 * 前端 API 封装 —— 调用后端 /api/*（Node+Express）
 * 统一处理：503(未配置 Key)/超时/网络错误 → 抛出带友好 message 的 Error
 * 未配置 Key 时后端返回 503，页面层应走本地规则兜底，绝不白屏。
 */
(function () {
  var BASE = '/api';

  function request(path, body, timeoutMs) {
    var timer = null;
    return Promise.race([
      fetch(BASE + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      }),
      new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(makeErr('AI_TIMEOUT', '请求超时，请稍后再试。'));
        }, timeoutMs || 60000);
      })
    ]).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () {
        throw makeErr('BAD_RESPONSE', '服务器返回异常，请稍后再试。');
      }).then(function (data) {
        if (!data || data.ok === false) {
          throw makeErr(data && data.code, (data && data.message) || '请求失败，请稍后再试。');
        }
        return data;
      });
    }).catch(function (err) {
      clearTimeout(timer);
      if (err && err.__wb) throw err;
      // fetch 网络层错误（服务器未启动 / 断网）
      throw makeErr('NETWORK', '无法连接 AI 服务，请确认后端已启动（backend/server.js）。');
    });
  }

  function makeErr(code, message) {
    var err = new Error(message);
    err.code = code;
    err.userMessage = message;
    err.__wb = true;
    return err;
  }

  window.WBApi = {
    /** AI 对话 → { reply } */
    chat: function (payload) { return request('/chat', payload, 60000); },
    /** 生成训练计划 → { plan } */
    generatePlan: function (profile) { return request('/generate-plan', { profile: profile }, 120000); },
    /** 今天练什么 → { recommendation } */
    recommendWorkout: function (profile, recentLogs) {
      return request('/recommend-workout', { profile: profile || {}, recentLogs: recentLogs || [] }, 60000);
    },
    /** 调整计划 → { plan } */
    adjustPlan: function (currentPlan, minutes, profile) {
      return request('/adjust-plan', { currentPlan: currentPlan, minutes: minutes, profile: profile || {} }, 120000);
    },
    /** 健康检查（探测后端是否可用） */
    health: function () {
      return fetch(BASE + '/health').then(function (r) { return r.json(); })
        .catch(function () { return { ok: false, aiConfigured: false }; });
    },
    /** 错误码判断 */
    isNotConfigured: function (err) { return err && (err.code === 'AI_NOT_CONFIGURED' || err.code === 'NETWORK'); }
  };
})();
