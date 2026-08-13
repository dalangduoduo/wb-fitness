/* ==========================================================================
 * 我AI健身 - 动作筛选服务（前端版）
 * 文件作用：AI 教练的数据访问层：按器械/肌群/训练目标筛选、随机推荐、
 *          难度推断、为 AI 精简候选数据。逻辑与 backend/services 保持一致。
 * 修改时间：2026-08-12
 * 功能说明：
 *   1. filterByEquipment：按器械精确筛选
 *   2. filterByMuscle：按目标肌群 / 参与肌群模糊筛选
 *   3. filterByGoal：按训练目标（增肌/减脂/塑形/体能/健康）加权筛选
 *   4. estimateLevel：难度推断（数据无 level 字段，用规则估算）
 *   5. slimForAI：精简字段供 AI 候选（降低 token 成本）
 * 引用方式：页面 <script src="js/exerciseService.js"></script>，之后用 WBService.*
 *          依赖 js/data.js（WBData）
 * ========================================================================== */

(function () {
  'use strict';

  /** 训练目标 → 筛选偏好（候选池加权用） */
  var GOAL_RULES = {
    'muscle':    { label: '增肌', prefer: ['barbell', 'dumbbell', 'ez barbell', 'smith machine'], compound: true,   minSets: 4 },
    'fat_loss':  { label: '减脂', prefer: ['body weight', 'kettlebell', 'stationary bike', 'rope'], compound: true,  includeCardio: true },
    'shaping':   { label: '塑形', prefer: ['dumbbell', 'cable', 'band', 'resistance band'], compound: false,          includeCardio: false },
    'endurance': { label: '体能', prefer: ['body weight', 'stationary bike', 'elliptical machine', 'rope'], compound: false, includeCardio: true },
    'health':    { label: '健康', prefer: ['body weight', 'band', 'stability ball'], compound: false, includeCardio: true }
  };

  /* ---------------------------------------------------------------------
   * 数据获取
   * ------------------------------------------------------------------- */

  /**
   * 获取全部动作（Promise）
   * @returns {Promise<Array>}
   */
  function fetchAll() {
    return WBData.fetchExercises();
  }

  /* ---------------------------------------------------------------------
   * 基础筛选
   * ------------------------------------------------------------------- */

  /**
   * 按器械筛选（支持数组 = 多选，任一匹配）
   * @param {string|string[]} equipment - 如 'dumbbell' 或 ['dumbbell','barbell']
   * @param {Array} [list] - 候选池（默认全部）
   * @returns {Array}
   */
  function filterByEquipment(equipment, list) {
    var source = list || WBData.getCached() || [];
    if (!equipment) return source.slice();
    var eqs = Array.isArray(equipment) ? equipment : [equipment];
    return source.filter(function (ex) {
      return eqs.indexOf(ex.equipment) !== -1;
    });
  }

  /**
   * 按肌群筛选：匹配 target / muscle_group / secondary_muscles 任一字段
   * @param {string|string[]} muscle - 如 'pectorals' 或 ['quads','glutes']
   * @param {Array} [list] - 候选池
   * @returns {Array}
   */
  function filterByMuscle(muscle, list) {
    var source = list || WBData.getCached() || [];
    if (!muscle) return source.slice();
    var muscles = Array.isArray(muscle) ? muscle : [muscle];
    return source.filter(function (ex) {
      var fields = [
        ex.target,
        ex.muscle_group,
        (ex.secondary_muscles || []).join(' ')
      ].join(' ').toLowerCase();
      for (var i = 0; i < muscles.length; i++) {
        if (fields.indexOf(muscles[i].toLowerCase()) !== -1) {
          return true;
        }
      }
      return false;
    });
  }

  /**
   * 按身体部位（body_part 原始值）筛选
   * @param {string|string[]} bodyPart - 如 'chest' 或 ['upper legs','lower legs']
   * @param {Array} [list] - 候选池
   * @returns {Array}
   */
  function filterByBodyPart(bodyPart, list) {
    var source = list || WBData.getCached() || [];
    if (!bodyPart) return source.slice();
    var parts = Array.isArray(bodyPart) ? bodyPart : [bodyPart];
    return source.filter(function (ex) {
      return parts.indexOf(ex.body_part) !== -1;
    });
  }

  /**
   * 按网站 6 大分类筛选（转发 WBData）
   * @param {string} categoryId - chest/back/shoulders/legs/abs/arms/all
   * @param {Array} [list] - 候选池
   * @returns {Array}
   */
  function filterByCategory(categoryId, list) {
    return WBData.filterByCategory(categoryId, list);
  }

  /* ---------------------------------------------------------------------
   * 训练目标筛选（AI 教练核心）
   * ------------------------------------------------------------------- */

  /**
   * 按训练目标生成候选池（加权排序：优先推荐符合目标的动作）
   * @param {string} goal - muscle/fat_loss/shaping/endurance/health
   * @param {object} [profile] - 用户画像（用于器械偏好）
   * @param {Array} [list] - 候选池（默认全部）
   * @returns {Array} 按推荐度排序后的候选池
   */
  function filterByGoal(goal, profile, list) {
    var source = list || WBData.getCached() || [];
    var rule = GOAL_RULES[goal];
    if (!rule) return source.slice();

    var userEquip = profile && profile.equipment ? profile.equipment : null;

    return source.filter(function (ex) {
      // 减脂/体能 → 保留有氧
      if (ex.category === 'cardio') {
        return !!rule.includeCardio;
      }
      // 非有氧动作
      if (rule.includeCardio === false && ex.category === 'cardio') {
        return false;
      }
      // 塑形/健康/体能 → 排除高门槛大重量复合动作（保守）
      if (!rule.compound && isHeavyCompound(ex)) {
        return false;
      }
      return true;
    }).sort(function (a, b) {
      return scoreForGoal(b, rule, userEquip) - scoreForGoal(a, rule, userEquip);
    });
  }

  /** 是否为高门槛大重量复合动作（进阶动作） */
  function isHeavyCompound(ex) {
    var equip = (ex.equipment || '').toLowerCase();
    if (equip === 'barbell' || equip === 'olympic barbell' || equip === 'smith machine') {
      return true;
    }
    var name = (ex.name || '').toLowerCase();
    return /deadlift|clean|snatch|squat|bench press|overhead press|military press|pull-up|chin-up|dip/.test(name);
  }

  /** 单动作对目标的匹配得分 */
  function scoreForGoal(ex, rule, userEquip) {
    var score = 0;
    var equip = ex.equipment;
    // 器械偏好
    if (rule.prefer.indexOf(equip) !== -1) score += 3;
    // 用户拥有该器械 → 加分
    if (userEquip && userEquip.indexOf(equip) !== -1) score += 4;
    // 徒手动作总是可用 → 小幅加分
    if (equip === 'body weight') score += 1;
    // 复合动作加分
    if (rule.compound && isHeavyCompound(ex)) score += 2;
    return score;
  }

  /* ---------------------------------------------------------------------
   * 综合查询
   * ------------------------------------------------------------------- */

  /**
   * 组合筛选：设备 + 分类 + 肌群 同时生效
   * @param {object} filters - { equipment, category, muscle, bodyPart, goal, profile }
   * @param {Array} [list] - 候选池
   * @returns {Array}
   */
  function query(filters, list) {
    var result = list || WBData.getCached() || [];
    filters = filters || {};

    if (filters.equipment) {
      result = filterByEquipment(filters.equipment, result);
    }
    if (filters.category) {
      result = filterByCategory(filters.category, result);
    }
    if (filters.bodyPart) {
      result = filterByBodyPart(filters.bodyPart, result);
    }
    if (filters.muscle) {
      result = filterByMuscle(filters.muscle, result);
    }
    if (filters.goal) {
      result = filterByGoal(filters.goal, filters.profile, result);
    }
    return result;
  }

  /**
   * 随机取 N 个（可带 filters）
   * @param {number} count
   * @param {object} [filters] - 见 query()
   * @param {Array} [list] - 候选池
   * @returns {Array}
   */
  function getRandom(count, filters, list) {
    var pool = filters ? query(filters, list) : (list || WBData.getCached() || []);
    return WBData.getRandomExercises(count, pool);
  }

  /**
   * 按 id 查动作（转发）
   * @param {string} id
   * @returns {object|null}
   */
  function getById(id) {
    return WBData.getExerciseById(id);
  }

  /**
   * 搜索（转发 WBData）
   * @param {string} keyword
   * @param {Array} [list]
   * @returns {Array}
   */
  function search(keyword, list) {
    return WBData.searchExercises(keyword, list);
  }

  /* ---------------------------------------------------------------------
   * 难度推断（数据无 level 字段）
   * ------------------------------------------------------------------- */

  /**
   * 估算动作难度：beginner / intermediate / advanced
   * @param {object} ex
   * @returns {string}
   */
  function estimateLevel(ex) {
    var name = (ex.name || '').toLowerCase();
    var equip = (ex.equipment || '').toLowerCase();
    var target = (ex.target || '').toLowerCase();

    // 高级：高难度复合 / 自重高难度
    var advanced = /deadlift|muscle-up|muscle up|handstand|pistol|clean and jerk|snatch|weighted pull|ring|front lever|back lever/.test(name) ||
      equip === 'barbell' && /squat|press|clean|snatch/.test(name);
    if (advanced) return 'advanced';

    // 入门：低冲击 / 徒手核心 / 拉伸 / 固定器械
    var beginner = /wall|stretch|sit-up|sit up|crunch|plank|bridge|roll|march|toe tap|knee|step-up|step up|flutter|bird dog/.test(name) ||
      equip === 'body weight' && /lunge|push|pull|squat|raise/.test(name) === false;
    if (beginner) return 'beginner';

    // 中等难度复合动作
    var intermediate = /pull-up|pull up|chin-up|chin up|dip|bench press|overhead press|row|squat|lunge/.test(name);
    if (intermediate) return 'intermediate';

    // 兜底：徒手 → 入门，器械 → 中级
    return equip === 'body weight' ? 'beginner' : 'intermediate';
  }

  /* ---------------------------------------------------------------------
   * AI 候选精简（降低 token 成本）
   * ------------------------------------------------------------------- */

  /**
   * 精简动作字段，供后端 / AI 使用（不含大段 instructions）
   * @param {Array} list - 动作列表
   * @param {number} [limit=30] - 最多保留条数
   * @returns {Array}
   */
  function slimForAI(list, limit) {
    var arr = list || WBData.getCached() || [];
    var n = limit || 30;
    return arr.slice(0, n).map(function (ex) {
      return {
        id: ex.id,
        name: ex.name,
        body_part: ex.body_part,
        equipment: ex.equipment,
        target: ex.target,
        muscle_group: ex.muscle_group,
        level: estimateLevel(ex)
      };
    });
  }

  // 暴露全局 API
  window.WBService = {
    GOAL_RULES: GOAL_RULES,
    CATEGORIES: WBData.CATEGORIES,
    fetchAll: fetchAll,
    filterByEquipment: filterByEquipment,
    filterByMuscle: filterByMuscle,
    filterByBodyPart: filterByBodyPart,
    filterByCategory: filterByCategory,
    filterByGoal: filterByGoal,
    query: query,
    getRandom: getRandom,
    getById: getById,
    search: search,
    estimateLevel: estimateLevel,
    slimForAI: slimForAI
  };
})();
