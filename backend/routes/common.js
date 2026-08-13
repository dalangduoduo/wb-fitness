'use strict';

/** 路由公共工具：统一响应与错误码映射（前端据此显示友好提示，不泄露 Key） */

function ok(res, data) {
  res.json(Object.assign({ ok: true }, data));
}

function badRequest(message) {
  const err = new Error(message || '请求参数错误');
  err.code = 'BAD_REQUEST';
  return err;
}

function notConfigured() {
  const err = new Error('AI 未配置');
  err.code = 'AI_NOT_CONFIGURED';
  return err;
}

/** 错误 → HTTP 状态 + 用户可读消息 */
const ERROR_MAP = {
  BAD_REQUEST: [400, '请求参数有误，请检查后重试。'],
  AI_NOT_CONFIGURED: [503, 'AI 教练暂时无法连接，请稍后再试。'],
  AI_TIMEOUT: [504, 'AI 请求超时，请稍后再试。'],
  AI_NETWORK: [502, '网络异常，无法连接 AI 服务。'],
  AI_AUTH: [502, 'API Key 无效或已过期，请检查 backend/.env 配置。'],
  AI_BALANCE: [402, 'AI 服务余额不足，请到平台充值后重试。'],
  AI_RATE_LIMIT: [429, '请求过于频繁，请稍后再试。'],
  AI_EMPTY: [502, 'AI 返回内容为空，请重试。'],
  AI_BAD_JSON: [502, 'AI 返回格式异常，请重试。'],
  INTERNAL: [500, '服务器内部错误，请稍后再试。']
};

function fail(res, err) {
  const code = err.code || 'INTERNAL';
  const [status, message] = ERROR_MAP[code] || ERROR_MAP.INTERNAL;
  if (code === 'INTERNAL' || code === 'AI_BAD_JSON') {
    console.error('[api error]', err.message);
  }
  res.status(status).json({
    ok: false,
    code,
    message,
    devMessage: process.env.NODE_ENV === 'production' ? undefined : err.message
  });
}

module.exports = { ok, fail, badRequest, notConfigured };
