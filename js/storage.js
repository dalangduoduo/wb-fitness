/* ==========================================================================
 * 我AI健身 - 本地存储模块
 * 文件作用：收藏动作 + 最近浏览记录（localStorage 封装）
 * 修改时间：2026-08-12
 * 功能说明：
 *   1. favorites：收藏动作 id 列表（可重复切换）
 *   2. recentViews：最近浏览记录（最多保留 10 条，最新在前）
 *   3. 所有操作都在内存缓存 + localStorage 同步，避免频繁读写
 * 引用方式：页面 <script src="js/storage.js"></script>，之后用 WBStore.*
 * ========================================================================== */

(function () {
  'use strict';

  /** 存储 key */
  var FAV_KEY = 'wb_favorites';
  var RECENT_KEY = 'wb_recent_views';
  var PROFILE_KEY = 'wb_profile';     /* AI 教练：用户画像 */
  var LOGS_KEY = 'wb_logs';           /* AI 教练：训练日志 */
  var PLAN_KEY = 'wb_plan';           /* AI 教练：当前训练计划 */

  /** 最近浏览最大条数 */
  var RECENT_MAX = 10;

  /**
   * 安全读取 JSON（解析失败返回默认值）
   * @param {string} key - localStorage key
   * @param {*} fallback - 默认值
   */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  /**
   * 安全写入 JSON
   * @param {string} key - localStorage key
   * @param {*} value - 任意可序列化值
   */
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // 存储满或隐私模式时报错，静默处理
      console.warn('localStorage 写入失败:', e);
    }
  }

  /** 收藏列表（内存缓存） */
  var favCache = null;

  /** 最近浏览列表（内存缓存） */
  var recentCache = null;

  /* ---------------------------------------------------------------------
   * 收藏动作
   * ------------------------------------------------------------------- */

  /**
   * 获取全部收藏动作 id
   * @returns {string[]}
   */
  function getFavorites() {
    if (favCache === null) {
      favCache = readJSON(FAV_KEY, []);
    }
    return favCache.slice();
  }

  /**
   * 判断动作是否已收藏
   * @param {string} id - 动作 id
   * @returns {boolean}
   */
  function isFavorite(id) {
    return getFavorites().indexOf(id) !== -1;
  }

  /**
   * 切换收藏状态
   * @param {string} id - 动作 id
   * @returns {boolean} 切换后是否处于收藏状态
   */
  function toggleFavorite(id) {
    if (favCache === null) {
      getFavorites();
    }
    var idx = favCache.indexOf(id);
    var added;
    if (idx === -1) {
      favCache.push(id);
      added = true;
    } else {
      favCache.splice(idx, 1);
      added = false;
    }
    writeJSON(FAV_KEY, favCache);
    return added;
  }

  /**
   * 清空全部收藏
   */
  function clearFavorites() {
    favCache = [];
    writeJSON(FAV_KEY, favCache);
  }

  /* ---------------------------------------------------------------------
   * 最近浏览记录
   * ------------------------------------------------------------------- */

  /**
   * 获取最近浏览动作 id 列表（最新在前）
   * @returns {string[]}
   */
  function getRecentViews() {
    if (recentCache === null) {
      recentCache = readJSON(RECENT_KEY, []);
    }
    return recentCache.slice();
  }

  /**
   * 记录一次浏览：去重后插入最前，最多保留 RECENT_MAX 条
   * @param {string} id - 动作 id
   */
  function addRecentView(id) {
    if (recentCache === null) {
      getRecentViews();
    }
    var idx = recentCache.indexOf(id);
    if (idx !== -1) {
      recentCache.splice(idx, 1);
    }
    recentCache.unshift(id);
    if (recentCache.length > RECENT_MAX) {
      recentCache = recentCache.slice(0, RECENT_MAX);
    }
    writeJSON(RECENT_KEY, recentCache);
  }

  /* ---------------------------------------------------------------------
   * AI 教练：用户画像 / 训练日志 / 训练计划
   * ------------------------------------------------------------------- */

  /**
   * 获取用户画像（未建档返回 null）
   * @returns {object|null} { nickname, gender, age, height, weight,
   *                          goal, experience, daysPerWeek, minutesPerSession,
   *                          place, equipment[], limitations[] }
   */
  function getProfile() {
    var p = readJSON(PROFILE_KEY, null);
    return p && typeof p === 'object' ? p : null;
  }

  /**
   * 保存用户画像（完全覆盖）
   * @param {object} profile
   */
  function saveProfile(profile) {
    writeJSON(PROFILE_KEY, profile || {});
  }

  /**
   * 获取全部训练日志（最新在前）
   * @returns {Array} 每条 { id, date, name, duration, status, exercises: [] }
   */
  function getLogs() {
    return readJSON(LOGS_KEY, []);
  }

  /**
   * 新增一条训练日志（插到最前，最多保留 200 条）
   * @param {object} log
   * @returns {Array} 更新后的日志列表
   */
  function addLog(log) {
    var logs = getLogs();
    var MAX = 200;
    logs.unshift(Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, log));
    if (logs.length > MAX) logs = logs.slice(0, MAX);
    writeJSON(LOGS_KEY, logs);
    return logs.slice();
  }

  /**
   * 删除一条训练日志
   * @param {string} id
   */
  function removeLog(id) {
    var logs = getLogs().filter(function (l) { return l.id !== id; });
    writeJSON(LOGS_KEY, logs);
    return logs;
  }

  /**
   * 获取当前训练计划（未生成返回 null）
   * @returns {object|null} { plan_name, goal, weekly_days, generated_at, sessions: [] }
   */
  function getPlan() {
    var p = readJSON(PLAN_KEY, null);
    return p && typeof p === 'object' ? p : null;
  }

  /**
   * 保存训练计划
   * @param {object} plan
   */
  function savePlan(plan) {
    writeJSON(PLAN_KEY, plan || null);
  }

  /**
   * 清除训练计划
   */
  function clearPlan() {
    try {
      localStorage.removeItem(PLAN_KEY);
    } catch (e) { /* 静默 */ }
  }

  // 暴露全局 API
  window.WBStore = {
    getFavorites: getFavorites,
    isFavorite: isFavorite,
    toggleFavorite: toggleFavorite,
    clearFavorites: clearFavorites,
    getRecentViews: getRecentViews,
    addRecentView: addRecentView,
    RECENT_MAX: RECENT_MAX,
    getProfile: getProfile,
    saveProfile: saveProfile,
    getLogs: getLogs,
    addLog: addLog,
    removeLog: removeLog,
    getPlan: getPlan,
    savePlan: savePlan,
    clearPlan: clearPlan
  };
})();
