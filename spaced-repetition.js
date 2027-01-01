/* reticentia · 错题本间隔重复（SM-2 改进版）
 * 纯函数模块，挂 window.SRS。不依赖框架，不直接读写 localStorage / 云。
 * 由 app.js 调用：normalizeMistakes 迁移旧数据、复习队列渲染、四档评分。
 */
(function () {
  "use strict";

  const INITIAL_EF = 2.5;          // 初始难度系数
  const MIN_EF = 1.3;              // 难度系数下限
  const RETRY_MINUTES = 10;        // 答错后重试间隔（分钟）
  const MASTER_REPETITIONS = 5;    // 连续成功 5 次视为掌握

  // 四档评分 → SM-2 质量分 q
  const QUALITY = { again: 1, hard: 3, good: 4, easy: 5 };

  function createInitialReview(now = Date.now()) {
    return {
      repetitions: 0,
      interval: 0,
      easeFactor: INITIAL_EF,
      dueAt: now,                  // 新题立即进入复习队列
      lastReviewedAt: null,
      lastQuality: null,
      lapses: 0,
      history: []
    };
  }

  /* 从旧版手动 status 迁移出初始 review（仅用于没有 review 字段的历史数据） */
  function migrateFromStatus(status, now = Date.now()) {
    const review = createInitialReview(now);
    if (status === "已掌握") {
      review.repetitions = MASTER_REPETITIONS;
      review.interval = 30;
      review.dueAt = now + 30 * 86400000;
    } else if (status === "已重做") {
      review.repetitions = 1;
      review.interval = 1;
      review.dueAt = now + 86400000;
    }
    return review;
  }

  /* 幂等规范化：已有 review 则整理字段；否则按旧 status 迁移 */
  function normalizeReview(raw, legacyStatus, now = Date.now()) {
    if (raw && typeof raw === "object" && Number.isFinite(Number(raw.easeFactor))) {
      return {
        repetitions: Math.max(0, Math.round(Number(raw.repetitions) || 0)),
        interval: Math.max(0, Math.round(Number(raw.interval) || 0)),
        easeFactor: Math.max(MIN_EF, Number(raw.easeFactor) || INITIAL_EF),
        dueAt: Number(raw.dueAt) || now,
        lastReviewedAt: Number(raw.lastReviewedAt) || null,
        lastQuality: Number(raw.lastQuality) || null,
        lapses: Math.max(0, Math.round(Number(raw.lapses) || 0)),
        history: Array.isArray(raw.history) ? raw.history.slice(-50) : []
      };
    }
    return migrateFromStatus(legacyStatus, now);
  }

  function updateEaseFactor(ef, quality) {
    const next = ef + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    return Math.max(MIN_EF, next);
  }

  function updateReview(review, quality, now = Date.now()) {
    const q = QUALITY[quality] != null ? QUALITY[quality] : Number(quality);
    const next = {
      repetitions: review.repetitions || 0,
      interval: review.interval || 0,
      easeFactor: review.easeFactor || INITIAL_EF,
      dueAt: review.dueAt || now,
      lastReviewedAt: now,
      lastQuality: q,
      lapses: review.lapses || 0,
      history: [...(review.history || []), { at: now, quality: q }].slice(-50)
    };

    next.easeFactor = updateEaseFactor(next.easeFactor, q);

    if (q < 3) {
      // 遗忘：重新进入短间隔
      next.repetitions = 0;
      next.interval = 0;
      next.lapses += 1;
      next.dueAt = now + RETRY_MINUTES * 60000;
    } else {
      next.repetitions += 1;
      if (next.repetitions === 1) next.interval = 1;
      else if (next.repetitions === 2) next.interval = 3;
      else next.interval = Math.max(1, Math.round(next.interval * next.easeFactor));

      if (q === 5) next.interval = Math.ceil(next.interval * 1.3);            // Easy 奖励
      if (q === 3) next.interval = Math.max(1, Math.ceil(next.interval * 0.8)); // Hard 保守

      next.dueAt = now + next.interval * 86400000;
    }
    return next;
  }

  function deriveStatus(review) {
    if (!review) return "未掌握";
    if (review.repetitions >= MASTER_REPETITIONS) return "已掌握";
    if (review.repetitions >= 1 || review.lapses >= 1) return "已重做";
    return "未掌握";
  }

  /* 待复习错题（dueAt <= now），按逾期程度、遗忘次数降序 */
  function getDue(mistakes, now = Date.now()) {
    return mistakes
      .filter((m) => m.review && m.review.dueAt <= now)
      .sort((a, b) => {
        const overA = now - a.review.dueAt;
        const overB = now - b.review.dueAt;
        if (overA !== overB) return overB - overA;
        return (b.review.lapses || 0) - (a.review.lapses || 0);
      });
  }

  /* 人类可读的到期文案 */
  function dueLabel(review, now = Date.now()) {
    if (!review) return "";
    if (review.dueAt <= now) {
      const overMinutes = Math.round((now - review.dueAt) / 60000);
      if (overMinutes < 60) return "现在";
      if (overMinutes < 1440) return `逾期 ${Math.round(overMinutes / 60)} 小时`;
      return `逾期 ${Math.round(overMinutes / 1440)} 天`;
    }
    const days = Math.round((review.dueAt - now) / 86400000);
    if (days <= 0) return "今天";
    if (days === 1) return "明天";
    return `${days} 天后`;
  }

  window.SRS = {
    QUALITY,
    INITIAL_EF,
    MIN_EF,
    MASTER_REPETITIONS,
    createInitialReview,
    normalizeReview,
    updateReview,
    deriveStatus,
    getDue,
    dueLabel
  };
})();
