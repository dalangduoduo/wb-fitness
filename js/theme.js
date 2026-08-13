/* ==========================================================================
 * 我AI健身 - 主题模块
 * 文件作用：深色模式切换（按钮 + localStorage 记忆）
 * 修改时间：2026-08-12
 * 功能说明：
 *   1. 读取 localStorage('wb_theme')，无记录时跟随系统偏好
 *   2. 提供 toggleTheme() 切换并持久化
 *   3. 页面加载时自动初始化按钮图标
 * 引用方式：所有页面 <script src="js/theme.js"></script>
 * ========================================================================== */

(function () {
  'use strict';

  /** 存储 key */
  var THEME_KEY = 'wb_theme';

  /**
   * 应用主题到 <html> 标签
   * @param {string} theme - 'light' | 'dark'
   */
  function applyTheme(theme) {
    var root = document.documentElement;
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
    } else {
      root.removeAttribute('data-theme');
    }
    // 同步切换按钮图标（☀️ / 🌙）
    var btns = document.querySelectorAll('[data-theme-toggle]');
    btns.forEach(function (btn) {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    });
  }

  /**
   * 获取当前应使用的主题
   * 优先级：localStorage > 系统偏好 > light
   */
  function getInitialTheme() {
    var saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    // 跟随系统深色模式偏好
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  /**
   * 切换主题（由按钮点击触发）
   */
  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark' : 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  }

  // 暴露给全局，供按钮 onclick 使用
  window.WBTheme = {
    toggle: toggleTheme,
    apply: applyTheme,
    init: function () {
      applyTheme(getInitialTheme());
    }
  };

  // DOM 就绪后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.WBTheme.init);
  } else {
    window.WBTheme.init();
  }
})();
