'use strict';

/**
 * AI Provider 适配层 —— 模型可替换，不把供应商写死在业务代码中。
 *
 * 通过环境变量切换：
 *   AI_PROVIDER = deepseek | qwen | openai | 任意 OpenAI 兼容服务
 *   AI_MODEL    = deepseek-chat / qwen-plus / gpt-4o-mini ...
 *   AI_API_KEY  = 对应平台的 API Key（仅后端读取）
 *   AI_BASE_URL = 自定义 OpenAI 兼容地址（可覆盖默认）
 *
 * 所有调用走 OpenAI 兼容的 /chat/completions 协议，
 * 新增服务商只需改 .env，无需改代码。
 */

const DEFAULT_BASE_URLS = {
  deepseek: 'https://api.deepseek.com/v1',
  openai: 'https://api.openai.com/v1',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
};

/** 根据环境变量解析最终 base URL */
function resolveBaseUrl(provider) {
  if (process.env.AI_BASE_URL) return process.env.AI_BASE_URL.replace(/\/+$/, '');
  return (DEFAULT_BASE_URLS[provider] || DEFAULT_BASE_URLS.openai);
}

/**
 * 是否已配置 API Key（未配置时前端走本地规则兜底）
 */
function isConfigured() {
  return !!(process.env.AI_API_KEY && process.env.AI_API_KEY !== 'your_api_key_here');
}

/**
 * 调用聊天补全（OpenAI 兼容）
 * @param {Object} opts
 * @param {Array}  opts.messages - [{role, content}]
 * @param {boolean} [opts.jsonMode] - 要求 JSON 输出
 * @param {number}  [opts.maxTokens]
 * @param {number}  [opts.timeoutMs] - 超时（默认 60s）
 * @returns {Promise<string>} 模型回复文本
 */
async function chatCompletion(opts) {
  const provider = process.env.AI_PROVIDER || 'deepseek';
  const baseUrl = resolveBaseUrl(provider);
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL || 'deepseek-chat';

  if (!key) {
    const err = new Error('AI_API_KEY 未配置');
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  const body = {
    model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.6,
    stream: false
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;
  if (opts.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const timeoutMs = opts.timeoutMs || 60000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (e) {
    clearTimeout(timer);
    const err = new Error('网络错误或请求超时，请稍后再试');
    err.code = e.name === 'AbortError' ? 'AI_TIMEOUT' : 'AI_NETWORK';
    throw err;
  }
  clearTimeout(timer);

  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = (j.error && (j.error.message || j.error.code)) || JSON.stringify(j).slice(0, 200);
    } catch (_) { /* ignore */ }
    const err = new Error(detail || `AI 服务返回 ${res.status}`);
    if (res.status === 401 || res.status === 403) {
      err.code = 'AI_AUTH';       // Key 错误
      err.userMessage = 'API Key 无效或已过期，请检查 backend/.env 配置';
    } else if (res.status === 402 || (detail && /balance|insufficient/i.test(detail))) {
      err.code = 'AI_BALANCE';    // 余额不足
      err.userMessage = 'AI 服务余额不足，请到平台充值';
    } else if (res.status === 429) {
      err.code = 'AI_RATE_LIMIT';
      err.userMessage = '请求过于频繁，请稍后再试';
    } else {
      err.code = 'AI_HTTP_' + res.status;
      err.userMessage = 'AI 服务暂时不可用，请稍后再试';
    }
    throw err;
  }

  const data = await res.json();
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!content) {
    const err = new Error('AI 返回内容为空');
    err.code = 'AI_EMPTY';
    throw err;
  }
  return content;
}

module.exports = { chatCompletion, isConfigured, resolveBaseUrl };
