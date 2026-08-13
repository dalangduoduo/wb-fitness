/* ==========================================================================
 * 我AI健身 - 数据模块
 * 文件作用：加载并缓存 exercises.json，提供搜索、分类筛选、随机推荐
 * 修改时间：2026-08-12
 * 功能说明：
 *   1. fetch 异步加载本地 JSON（仅一次，之后走内存缓存）
 *   2. 搜索：支持英文（名称/目标肌群/器械）与中文关键词映射
 *   3. 分类：6 大分类 → 数据 body_part 枚举值映射
 *   4. 工具：按 id 查询、随机推荐、中英对照翻译
 * 引用方式：页面 <script src="js/data.js"></script>，之后用 WBData.*
 * ========================================================================== */

(function () {
  'use strict';

  /** 数据文件路径（相对页面根目录） */
  var DATA_URL = 'data/exercises.json';

  /** 全部动作缓存 */
  var allExercises = null;

  /** 数据加载 Promise（防止重复请求） */
  var loadPromise = null;

  /* ---------------------------------------------------------------------
   * 常量：分类映射与翻译
   * ------------------------------------------------------------------- */

  /**
   * 网站 6 大分类 → 数据 body_part 枚举值
   * key: 分类 id（用于筛选按钮）; label: 中文名; en: 英文名; parts: 对应 body_part 列表
   */
  var CATEGORIES = [
    { id: 'chest',    label: '胸部', en: 'Chest',    parts: ['chest'] },
    { id: 'back',     label: '背部', en: 'Back',     parts: ['back'] },
    { id: 'shoulders', label: '肩部', en: 'Shoulders', parts: ['shoulders'] },
    { id: 'legs',     label: '腿部', en: 'Legs',     parts: ['upper legs', 'lower legs'] },
    { id: 'abs',      label: '腹肌', en: 'Abs',      parts: ['waist'] },
    { id: 'arms',     label: '手臂', en: 'Arms',     parts: ['upper arms', 'lower arms'] }
  ];

  /** 身体部位中英对照（详情页展示用） */
  var BODY_PART_ZH = {
    'chest': '胸部', 'back': '背部', 'shoulders': '肩部',
    'upper legs': '大腿', 'lower legs': '小腿', 'waist': '腰腹',
    'upper arms': '上臂', 'lower arms': '前臂', 'cardio': '有氧', 'neck': '颈部'
  };

  /** 器械中英对照（详情页展示用） */
  var EQUIPMENT_ZH = {
    'body weight': '徒手', 'dumbbell': '哑铃', 'cable': '绳索',
    'barbell': '杠铃', 'leverage machine': '杠杆器械', 'band': '弹力带',
    'smith machine': '史密斯机', 'kettlebell': '壶铃', 'weighted': '负重',
    'stability ball': '健身球', 'ez barbell': 'EZ杠铃', 'assisted': '辅助',
    'sled machine': '雪橇机', 'medicine ball': '药球', 'rope': '绳索',
    'roller': '泡沫轴', 'resistance band': '阻力带', 'bosu ball': '波速球',
    'olympic barbell': '奥杆', 'wheel roller': '健腹轮', 'upper body ergometer': '上肢功率车',
    'skierg machine': '滑雪划船机', 'hammer': '锤子', 'stationary bike': '固定单车',
    'tire': '轮胎', 'trap bar': '六角杠铃', 'elliptical machine': '椭圆机',
    'stepmill machine': '台阶机'
  };

  /** 中文关键词 → 英文搜索词 映射表（支持中文搜索） */
  var ZH_KEYWORD_MAP = {
    '胸': ['chest', 'pectoral', 'pec', 'bench', 'fly', 'push-up', 'push up', 'dip'],
    '背': ['back', 'lat', 'row', 'pull', 'deadlift', 'chin'],
    '肩': ['shoulder', 'deltoid', 'delt', 'raise', 'press'],
    '腿': ['leg', 'squat', 'lunge', 'quad', 'hamstring', 'calf', 'calf raise', 'glute', 'hip', 'thigh'],
    '臀': ['glute', 'hip', 'bridge', 'kickback', 'leg'],
    '腹': ['abs', 'abdominal', 'crunch', 'sit-up', 'sit up', 'core', 'waist', 'plank', 'torso', 'twist', 'roll'],
    '臂': ['arm', 'biceps', 'triceps', 'forearm', 'curl', 'extension', 'hammer', 'wrist'],
    '手': ['arm', 'wrist', 'grip', 'forearm', 'curl'],
    '卧推': ['bench press', 'bench'],
    '深蹲': ['squat'],
    '硬拉': ['deadlift'],
    '划船': ['row'],
    '推举': ['press'],
    '弯举': ['curl'],
    '飞鸟': ['fly'],
    '平举': ['raise'],
    '卷腹': ['crunch', 'sit-up', 'sit up'],
    '俯卧撑': ['push-up', 'push up'],
    '引体': ['pull-up', 'pull up', 'chin-up', 'chin up'],
    '臀桥': ['bridge', 'hip thrust'],
    '平板': ['plank', 'core'],
    '拉伸': ['stretch'],
    '提踵': ['calf raise', 'calf'],
    '箭步': ['lunge'],
    '壶铃': ['kettlebell'],
    '哑铃': ['dumbbell'],
    '杠铃': ['barbell'],
    '绳索': ['cable'],
    '弹力': ['band', 'resistance'],
    '徒手': ['body weight', 'bodyweight'],
    '有氧': ['cardio', 'aerobic', 'running', 'jump', 'cycle', 'ergometer']
  };

  /* ---------------------------------------------------------------------
   * 数据加载
   * ------------------------------------------------------------------- */

  /**
   * 加载全部动作数据（带缓存，并发安全）
   * @returns {Promise<Array>} 全部动作数组
   */
  function fetchExercises() {
    if (allExercises) {
      return Promise.resolve(allExercises);
    }
    if (!loadPromise) {
      loadPromise = fetch(DATA_URL)
        .then(function (res) {
          if (!res.ok) {
            throw new Error('数据加载失败: HTTP ' + res.status);
          }
          return res.json();
        })
        .then(function (data) {
          allExercises = data;
          return data;
        })
        .catch(function (err) {
          // 失败后允许重试
          loadPromise = null;
          throw err;
        });
    }
    return loadPromise;
  }

  /* ---------------------------------------------------------------------
   * 查询工具
   * ------------------------------------------------------------------- */

  /**
   * 同步获取已缓存数据（未加载完成返回 null）
   * @returns {Array|null}
   */
  function getCached() {
    return allExercises;
  }

  /**
   * 按 id 查找动作
   * @param {string} id - 动作 id（如 "0001"）
   * @returns {Object|null}
   */
  function getExerciseById(id) {
    if (!allExercises) return null;
    for (var i = 0; i < allExercises.length; i++) {
      if (allExercises[i].id === id) {
        return allExercises[i];
      }
    }
    return null;
  }

  /**
   * 随机取 N 个动作（不重复）
   * @param {number} count - 数量
   * @param {Array} [pool] - 候选池（默认全部）
   * @returns {Array}
   */
  function getRandomExercises(count, pool) {
    var source = pool || allExercises || [];
    var list = source.slice();
    // Fisher-Yates 洗牌
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list.slice(0, Math.min(count, list.length));
  }

  /* ---------------------------------------------------------------------
   * 搜索
   * ------------------------------------------------------------------- */

  /**
   * 将中文关键词翻译为对应的英文搜索词集合
   * @param {string} keyword - 用户输入（小写化后）
   * @returns {string[]} 英文关键词数组
   */
  function zhToEnKeywords(keyword) {
    var results = [];
    var zhKeys = Object.keys(ZH_KEYWORD_MAP);
    for (var i = 0; i < zhKeys.length; i++) {
      var zhKey = zhKeys[i];
      // 中文关键词包含在用户输入中（或反向：用户输入包含中文关键词）
      if (keyword.indexOf(zhKey) !== -1) {
        results = results.concat(ZH_KEYWORD_MAP[zhKey]);
      }
    }
    return results;
  }

  /**
   * 搜索动作：英文直接匹配字段；中文通过映射表转英文后匹配
   * @param {string} keyword - 搜索词
   * @param {Array} [list] - 待搜索列表（默认全部）
   * @returns {Array} 匹配结果
   */
  function searchExercises(keyword, list) {
    var source = list || allExercises || [];
    if (!keyword) return source.slice();

    var kw = keyword.toLowerCase().trim();
    if (!kw) return source.slice();

    // 构造英文关键词集合：[原始英文词, ...中文映射词]
    var enKeywords = [kw].concat(zhToEnKeywords(kw));
    // 判断是否包含中文（用于反向匹配：中文词包含英文词？不适用，直接匹配即可）
    var hasCJK = /[\u4e00-\u9fa5]/.test(kw);

    return source.filter(function (ex) {
      // 拼接可搜索字段（小写）
      var haystack = [
        ex.name,
        ex.category,
        ex.equipment,
        ex.muscle_group,
        ex.target,
        (ex.secondary_muscles || []).join(' ')
      ].join(' ').toLowerCase();

      // 英文关键词匹配
      for (var i = 0; i < enKeywords.length; i++) {
        if (haystack.indexOf(enKeywords[i]) !== -1) {
          return true;
        }
      }

      // 中文：再尝试匹配中文映射（关键词包含中文词根时）
      if (hasCJK) {
        var zhTerms = zhToEnKeywords(kw);
        for (var j = 0; j < zhTerms.length; j++) {
          if (haystack.indexOf(zhTerms[j]) !== -1) {
            return true;
          }
        }
      }
      return false;
    });
  }

  /* ---------------------------------------------------------------------
   * 分类筛选
   * ------------------------------------------------------------------- */

  /**
   * 获取某分类下的动作（按 body_part 映射）
   * @param {string} categoryId - 分类 id：chest/back/shoulders/legs/abs/arms
   * @param {Array} [list] - 待筛选列表（默认全部）
   * @returns {Array}
   */
  function filterByCategory(categoryId, list) {
    var source = list || allExercises || [];
    if (!categoryId || categoryId === 'all') {
      return source.slice();
    }
    var cat = null;
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === categoryId) {
        cat = CATEGORIES[i];
        break;
      }
    }
    if (!cat) return source.slice();

    return source.filter(function (ex) {
      return cat.parts.indexOf(ex.body_part) !== -1;
    });
  }

  /* ---------------------------------------------------------------------
   * 翻译工具（展示用）
   * ------------------------------------------------------------------- */

  /**
   * 身体部位中文名
   * @param {string} en - 英文 body_part
   * @returns {string}
   */
  function bodyPartZh(en) {
    return BODY_PART_ZH[en] || en;
  }

  /**
   * 器械中文名（首字母大写优化英文显示）
   * @param {string} en - 英文 equipment
   * @returns {string}
   */
  function equipmentZh(en) {
    if (EQUIPMENT_ZH[en]) return EQUIPMENT_ZH[en];
    // 无映射时返回首字母大写的原文
    return en.charAt(0).toUpperCase() + en.slice(1);
  }

  /**
   * 目标肌群中文名（基于常见映射，未命中返回首字母大写原文）
   * @param {string} en - 英文 target
   * @returns {string}
   */
  function targetZh(en) {
    var map = {
      'abs': '腹肌', 'pectorals': '胸肌', 'biceps': '肱二头肌',
      'glutes': '臀肌', 'delts': '三角肌', 'triceps': '肱三头肌',
      'upper back': '上背部', 'lats': '背阔肌', 'calves': '小腿',
      'quads': '股四头肌', 'forearms': '前臂', 'cardiovascular system': '心肺系统',
      'hamstrings': '腘绳肌', 'spine': '脊柱', 'traps': '斜方肌',
      'adductors': '内收肌', 'abductors': '外展肌', 'lower back': '下背部',
      'neck': '颈部', 'shoulders': '肩部', 'chest': '胸部'
    };
    return map[en] || (en.charAt(0).toUpperCase() + en.slice(1));
  }

  /**
   * 动作名称：优先用中文？数据无中文名，返回英文原名
   * @param {Object} ex - 动作对象
   * @returns {string}
   */
  function nameZh(ex) {
    return ex.name;
  }

  /**
   * 根据目标肌群或名称生成推荐组次（按部位经验值）
   * @param {Object} ex - 动作对象
   * @returns {{sets:number, reps:string, rest:string}}
   */
  function getRecommendedSets(ex) {
    var target = (ex.target || '').toLowerCase();
    // 徒手/核心类动作 → 高次数
    var bodyweight = (ex.equipment || '') === 'body weight';
    var isCardio = (ex.category || '') === 'cardio';
    var isCore = ['abs', 'spine', 'waist'].indexOf(target) !== -1;

    if (isCardio) {
      return { sets: 3, reps: '20-30 次', rest: '休息 60s' };
    }
    if (bodyweight || isCore) {
      return { sets: 3, reps: '12-20 次', rest: '休息 45s' };
    }
    // 大重量复合动作 → 较低次数
    var compound = ['lats', 'pectorals', 'glutes', 'quads', 'upper back'].indexOf(target) !== -1;
    if (compound) {
      return { sets: 4, reps: '8-12 次', rest: '休息 90s' };
    }
    // 孤立动作
    return { sets: 3, reps: '10-15 次', rest: '休息 60s' };
  }

  // 暴露全局 API
  window.WBData = {
    CATEGORIES: CATEGORIES,
    fetchExercises: fetchExercises,
    getCached: getCached,
    getExerciseById: getExerciseById,
    getRandomExercises: getRandomExercises,
    searchExercises: searchExercises,
    filterByCategory: filterByCategory,
    bodyPartZh: bodyPartZh,
    equipmentZh: equipmentZh,
    targetZh: targetZh,
    nameZh: nameZh,
    getRecommendedSets: getRecommendedSets
  };
})();
