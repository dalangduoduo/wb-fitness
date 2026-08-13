/* ==========================================================================
 * 我AI健身 - UI 渲染模块
 * 文件作用：公共导航/页脚注入、动作卡片渲染、分页、懒加载、收藏按钮交互
 * 修改时间：2026-08-12
 * 功能说明：
 *   1. renderNav/renderFooter：向页面注入统一导航与页脚（高亮当前页）
 *   2. createCard：生成单个动作卡片（含图片懒加载、收藏按钮）
 *   3. renderPagination：分页按钮（页码省略号算法）
 *   4. mountFavButtons：为容器内收藏按钮绑定事件
 *   5. getQueryParam：URL 参数读取（详情页传 id 用）
 * 引用方式：页面 <script src="js/ui.js"></script>，之后用 WBUI.*
 * ========================================================================== */

(function () {
  'use strict';

  /** 每页动作数量 */
  var PAGE_SIZE = 24;

  /** 部位徽章配色（body_part → 颜色，全站卡片统一） */
  var BADGE_COLORS = {
    'chest':       '#e8503a',   /* 胸-红 */
    'back':        '#3a6fd8',   /* 背-蓝 */
    'shoulders':   '#f08c2e',   /* 肩-橙 */
    'upper legs':  '#7c5ce0',   /* 腿-紫 */
    'lower legs':  '#7c5ce0',
    'waist':       '#00a862',   /* 腹-绿 */
    'upper arms':  '#e04a9a',   /* 臂-粉 */
    'lower arms':  '#e04a9a',
    'cardio':      '#18a8c4',   /* 有氧-青 */
    'neck':        '#8a94a6'    /* 颈-灰 */
  };

  /** 导航菜单配置（PC 顶部菜单，页面路径 → 菜单 id） */
  var NAV_ITEMS = [
    { href: 'index.html',     label: '首页' },
    { href: 'exercise.html',  label: '动作库' },
    { href: 'plan.html',      label: '训练计划' },
    { href: 'coach.html',     label: 'AI教练' },
    { href: 'history.html',   label: '训练记录' },
    { href: 'favorites.html', label: '收藏' },
    { href: 'about.html',     label: '关于' }
  ];

  /** 手机底部 Tab 配置（5 个，页面路径 → { 名称, 图标 }） */
  var BOTTOM_TABS = [
    { href: 'index.html',     label: '首页',    icon: '🏠' },
    { href: 'exercise.html',  label: '动作',    icon: '📚' },
    { href: 'plan.html',      label: '计划',    icon: '📋' },
    { href: 'coach.html',     label: 'AI教练',  icon: '🤖' },
    { href: 'favorites.html', label: '我的',    icon: '❤️' }
  ];

  /**
   * 注入统一导航栏
   * @param {string} active - 当前页面对应菜单 id（如 'index.html'）
   */
  function renderNav(active) {
    var placeholder = document.getElementById('site-nav');
    if (!placeholder) return;

    var links = NAV_ITEMS.map(function (item) {
      var cls = item.href === active ? ' class="active"' : '';
      return '<a href="' + item.href + '"' + cls + '>' + item.label + '</a>';
    }).join('');

    placeholder.outerHTML =
      '<header class="navbar" id="site-nav">' +
        '<div class="navbar-inner">' +
          '<a class="nav-logo" href="index.html">' +
            '<span class="logo-icon">💪</span>' +
            '<span class="logo-text">我AI<span>健身</span></span>' +
          '</a>' +
          '<nav class="nav-links" id="navLinks">' + links + '</nav>' +
          '<div class="nav-actions">' +
            '<button class="theme-toggle" data-theme-toggle onclick="WBTheme.toggle()" title="切换深色/浅色模式">🌙</button>' +
            '<button class="nav-toggle" id="navToggle" aria-label="打开菜单">' +
              '<span></span><span></span><span></span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</header>';

    // 移动端菜单展开/收起
    var toggle = document.getElementById('navToggle');
    var navLinks = document.getElementById('navLinks');
    if (toggle && navLinks) {
      toggle.addEventListener('click', function () {
        toggle.classList.toggle('open');
        navLinks.classList.toggle('open');
      });
    }

    // 手机底部 Tab（与顶部导航一起注入）
    renderBottomNav(active);
  }

  /**
   * 注入手机端底部 Tab 导航（fixed 固定在屏幕底部）
   * @param {string} active - 当前页面路径
   */
  function renderBottomNav(active) {
    var existing = document.getElementById('bottomTab');
    if (existing) existing.remove();

    var html = BOTTOM_TABS.map(function (tab) {
      var cls = tab.href === active ? ' class="active"' : '';
      return '<a href="' + tab.href + '"' + cls + '>' +
               '<span class="tab-icon">' + tab.icon + '</span>' +
               '<span class="tab-label">' + tab.label + '</span>' +
             '</a>';
    }).join('');

    var nav = document.createElement('nav');
    nav.className = 'bottom-tab';
    nav.id = 'bottomTab';
    nav.setAttribute('aria-label', '底部导航');
    nav.innerHTML = html;
    document.body.appendChild(nav);
  }

  /**
   * 注入统一页脚
   */
  function renderFooter() {
    var placeholder = document.getElementById('site-footer');
    if (!placeholder) return;
    placeholder.outerHTML =
      '<footer class="footer" id="site-footer">' +
        '<div class="footer-inner">' +
          '<span class="footer-slogan">💪 你偶尔找不到方向是正常的，那就健身吧</span>' +
          '<span>我AI健身 · 个人学习项目 · 非商业用途</span>' +
        '</div>' +
      '</footer>';
  }

  /* ---------------------------------------------------------------------
   * 动作卡片
   * ------------------------------------------------------------------- */

  /**
   * 生成单个动作卡片 HTML 字符串
   * @param {Object} ex - 动作数据对象
   * @param {boolean} [withFav=true] - 是否显示收藏按钮
   * @returns {string}
   */
  function cardHTML(ex, withFav) {
    var isFav = window.WBStore ? WBStore.isFavorite(ex.id) : false;
    var favBtn = withFav === false ? '' :
      '<button class="card-fav' + (isFav ? ' faved' : '') + '" data-fav="' + ex.id + '" ' +
      'title="' + (isFav ? '取消收藏' : '收藏') + '">' + (isFav ? '❤️' : '🤍') + '</button>';

    var partZh = window.WBData ? WBData.bodyPartZh(ex.body_part) : ex.body_part;
    var equipZh = window.WBData ? WBData.equipmentZh(ex.equipment) : ex.equipment;
    var badgeColor = BADGE_COLORS[ex.body_part] || '#00a862';

    return (
      '<article class="exercise-card fade-in-up" data-id="' + ex.id + '">' +
        '<div class="card-media">' +
          '<img src="' + ex.image + '" alt="' + ex.name + '" loading="lazy">' +
          '<span class="card-badge" style="background:' + badgeColor + '">' + partZh + '</span>' +
          favBtn +
        '</div>' +
        '<div class="card-body">' +
          '<h3 class="card-title">' + ex.name + '</h3>' +
          '<div class="card-tags">' +
            '<span class="card-tag muted">' + equipZh + '</span>' +
          '</div>' +
          '<div class="card-footer">' +
            '<button class="btn btn-outline btn-sm btn-block">查看详情</button>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  /**
   * 将动作列表渲染进容器（含点击跳转详情 + 收藏按钮绑定）
   * @param {HTMLElement} container - 目标容器
   * @param {Array} list - 动作列表
   * @param {boolean} [withFav=true] - 是否显示收藏按钮
   */
  function renderCards(container, list, withFav) {
    if (!container) return;
    var html = list.map(function (ex) {
      return cardHTML(ex, withFav);
    }).join('');
    container.innerHTML = html;
    mountCardEvents(container);
  }

  /**
   * 为容器内卡片绑定：点击跳详情、收藏按钮切换
   * @param {HTMLElement} container
   */
  function mountCardEvents(container) {
    if (!container || !window.WBStore) return;

    // 收藏按钮（阻止冒泡，避免触发卡片跳转）
    var favBtns = container.querySelectorAll('.card-fav');
    favBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-fav');
        var added = WBStore.toggleFavorite(id);
        if (added) {
          btn.classList.add('faved');
          btn.textContent = '❤️';
          btn.title = '取消收藏';
        } else {
          btn.classList.remove('faved');
          btn.textContent = '🤍';
          btn.title = '收藏';
        }
      });
    });

    // 卡片点击 → 详情页
    var cards = container.querySelectorAll('.exercise-card');
    cards.forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-id');
        if (id) {
          window.location.href = 'detail.html?id=' + id;
        }
      });
    });
  }

  /**
   * 渲染骨架屏（数据加载中占位）
   * @param {HTMLElement} container
   * @param {number} [count=8]
   */
  function renderSkeleton(container, count) {
    if (!container) return;
    var n = count || 8;
    var html = '';
    for (var i = 0; i < n; i++) {
      html += '<div class="skeleton"></div>';
    }
    container.innerHTML = html;
  }

  /* ---------------------------------------------------------------------
   * 分页
   * ------------------------------------------------------------------- */

  /**
   * 渲染分页控件
   * @param {HTMLElement} container - 分页容器
   * @param {number} current - 当前页（从 1 起）
   * @param {number} total - 总页数
   * @param {Function} onGo - 翻页回调（接收页码）
   */
  function renderPagination(container, current, total, onGo) {
    if (!container) return;
    if (total <= 1) {
      container.innerHTML = '';
      return;
    }

    /**
     * 生成页码按钮 html
     * @param {number} page
     * @returns {string}
     */
    function btn(page, label, disabled, isActive) {
      var cls = 'page-btn' + (isActive ? ' active' : '');
      var dis = disabled ? ' disabled' : '';
      return '<button class="' + cls + '" data-page="' + page + '"' + dis + '>' +
        (label !== undefined ? label : page) + '</button>';
    }

    var html = '';
    html += btn(current - 1, '‹', current <= 1, false);

    // 页码窗口算法：始终显示第1页与最后一页，中间按窗口展开
    var pages = [];
    var maxVisible = 5;
    var start = Math.max(2, current - 1);
    var end = Math.min(total - 1, current + 1);
    // 调整窗口
    if (end - start < maxVisible - 2) {
      if (start === 2) {
        end = Math.min(total - 1, start + (maxVisible - 2));
      } else {
        start = Math.max(2, end - (maxVisible - 2));
      }
    }
    pages.push(1);
    if (start > 2) pages.push('...');
    for (var p = start; p <= end; p++) pages.push(p);
    if (end < total - 1) pages.push('...');
    pages.push(total);

    pages.forEach(function (item) {
      if (item === '...') {
        html += '<span class="page-btn" style="border:none;background:transparent;color:var(--text-tertiary)">…</span>';
      } else {
        html += btn(item, undefined, false, item === current);
      }
    });

    html += btn(current + 1, '›', current >= total, false);
    container.innerHTML = html;

    // 绑定点击
    container.querySelectorAll('.page-btn[data-page]').forEach(function (el) {
      el.addEventListener('click', function () {
        var page = parseInt(el.getAttribute('data-page'), 10);
        if (page >= 1 && page <= total && page !== current) {
          onGo(page);
        }
      });
    });
  }

  /* ---------------------------------------------------------------------
   * URL 工具
   * ------------------------------------------------------------------- */

  /**
   * 读取 URL 查询参数
   * @param {string} name - 参数名
   * @returns {string|null}
   */
  function getQueryParam(name) {
    var params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  /**
   * 显示空状态提示
   * @param {HTMLElement} container - 容器
   * @param {string} message - 提示文案
   */
  function showEmpty(container, message) {
    if (!container) return;
    container.innerHTML =
      '<div class="state-hint">' +
        '<span class="state-icon">🔍</span>' +
        '<p>' + (message || '没有找到匹配的动作') + '</p>' +
      '</div>';
  }

  /**
   * 显示加载失败提示（含重试按钮）
   * @param {HTMLElement} container
   * @param {Function} retry - 重试回调
   */
  function showError(container, retry) {
    if (!container) return;
    container.innerHTML =
      '<div class="state-hint">' +
        '<span class="state-icon">⚠️</span>' +
        '<p>数据加载失败。请确认通过本地服务器或 GitHub Pages 访问。</p>' +
        '<button class="btn btn-outline" style="margin-top:16px" onclick="' +
        (retry ? 'window.location.reload()' : 'window.location.reload()') +
        '">重新加载</button>' +
      '</div>';
  }

  // 暴露全局 API
  window.WBUI = {
    PAGE_SIZE: PAGE_SIZE,
    renderNav: renderNav,
    renderBottomNav: renderBottomNav,
    renderFooter: renderFooter,
    cardHTML: cardHTML,
    renderCards: renderCards,
    mountCardEvents: mountCardEvents,
    renderSkeleton: renderSkeleton,
    renderPagination: renderPagination,
    getQueryParam: getQueryParam,
    showEmpty: showEmpty,
    showError: showError
  };
})();
