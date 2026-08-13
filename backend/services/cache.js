'use strict';

/**
 * 极简内存缓存：相同请求（如相同画像+筛选条件生成计划）直接复用，
 * 减少 AI 调用次数、控制成本。
 */

const TTL_DEFAULT = 10 * 60 * 1000; // 10 分钟

const store = new Map();

/** 生成请求缓存 key */
function cacheKey(prefix, obj) {
  return prefix + ':' + JSON.stringify(obj);
}

/** 读取缓存（过期自动清理） */
function get(key) {
  const item = store.get(key);
  if (!item) return null;
  if (Date.now() > item.expireAt) {
    store.delete(key);
    return null;
  }
  return item.value;
}

/** 写入缓存 */
function set(key, value, ttlMs) {
  store.set(key, {
    value,
    expireAt: Date.now() + (ttlMs || TTL_DEFAULT)
  });
  // 简单防膨胀：超 500 条清空最旧一半
  if (store.size > 500) {
    const keys = [...store.keys()];
    keys.slice(0, Math.floor(keys.length / 2)).forEach((k) => store.delete(k));
  }
}

function clear() {
  store.clear();
}

module.exports = { get, set, clear, cacheKey, TTL_DEFAULT };
