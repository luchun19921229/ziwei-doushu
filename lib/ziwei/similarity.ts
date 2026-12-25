/**
 * 相似命盘搜索算法
 * 基于多维特征加权比较：
 * - 星曜分布 (50%): 14主星 × 12宫位的位置匹配
 * - 命宫位置 (25%): 命宫地支是否相同
 * - 五行局   (15%): 五行局是否相同
 * - 四化格局 (10%): 四化星是否相同
 */

import { LunarMonth, Solar } from 'lunar-javascript';
import { generateChart } from './algorithm';
import type { ZiweiChart } from './types';

// 14 major stars — same order as build-similarity-index
export const MAJOR_STARS = [
  '紫微', '天机', '太阳', '武曲', '天同', '廉贞',
  '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'
];
const STAR_INDEX: Record<string, number> = {};
MAJOR_STARS.forEach((s, i) => { STAR_INDEX[s] = i; });

// ─── 权重配置 ────────────────────────────────────────────────────
export const WEIGHTS = {
  starDistribution: 0.50,  // 星曜分布匹配
  mingGong: 0.25,          // 命宫位置匹配
  wuxingJu: 0.15,          // 五行局匹配
  siHua: 0.10,             // 四化格局匹配
};

// ─── 索引记录类型（与 build-similarity-index.ts 输出一致）─────────
export interface CompactRecord {
  y: number;    // year
  m: number;    // month
  d: number;    // day
  h: number;    // hour branch
  g: number;    // gender 0=male 1=female
  mg?: number;  // mingGong branch (optional for legacy index compatibility)
  sg: number;   // shenGong branch
  jn: string;   // wuxingJuName
  sp: number[]; // star presence: 14 values, each = palace branch (0-11) or 12=absent
  sh: number[]; // siHua: [禄starIdx, 权starIdx, 科starIdx, 忌starIdx], 14=absent
}

export interface SimilarityIndex {
  totalCharts: number;
  generatedAt: string;
  bucketCount: number;
  buckets: Record<string, CompactRecord[]>;
}

export interface QueryFeatures {
  mingGongBranch: number;
  wuxingJu: number;
  starPresence: number[];
  siHua: number[];
}

export interface SearchResult {
  record: CompactRecord;
  score: number;
  details: {
    starMatch: number;     // 0-14: how many stars in same position
    starTotal: number;     // always 14
    mingGongMatch: boolean;
    wuxingJuMatch: boolean;
    siHuaMatch: number;    // 0-4: how many sihua stars match
  };
}

// ─── 从 ZiweiChart 提取特征向量 ──────────────────────────────────
export function extractFeatures(chart: ZiweiChart): QueryFeatures {
  // Star presence: 14 major stars → which palace branch (0-11) or 12=absent
  const starPresence: number[] = new Array(14).fill(12);
  for (const palace of chart.palaces) {
    if (!palace.stars) continue;
    for (const star of palace.stars) {
      const idx = STAR_INDEX[star.name];
      if (idx !== undefined) {
        starPresence[idx] = palace.branch;
      }
    }
  }

  // SiHua: find the 4 sihua stars
  const sihua: number[] = [14, 14, 14, 14]; // 禄权科忌
  const sihuaOrder: Record<string, number> = { '禄': 0, '权': 1, '科': 2, '忌': 3 };
  for (const palace of chart.palaces) {
    if (!palace.stars) continue;
    for (const star of palace.stars) {
      if (star.siHua && sihuaOrder[star.siHua] !== undefined) {
        const sihuaIdx = sihuaOrder[star.siHua];
        const starIdx = STAR_INDEX[star.name];
        if (starIdx !== undefined) {
          sihua[sihuaIdx] = starIdx;
        }
      }
    }
  }

  return {
    mingGongBranch: chart.mingGongBranch,
    wuxingJu: chart.wuxingJu,
    starPresence,
    siHua: sihua,
  };
}

// ─── 相似度计算 ──────────────────────────────────────────────────

/**
 * 计算两个特征向量的相似度 (0-100)
 * @param fallbackMingGong 旧版索引未存储 record.mg 时，可传入桶对应的命宫地支
 */
export function computeSimilarity(
  queryFeatures: QueryFeatures,
  record: CompactRecord,
  fallbackMingGong?: number,
): SearchResult {
  // 1. Star distribution: count matching positions
  let starMatch = 0;
  for (let i = 0; i < 14; i++) {
    if (queryFeatures.starPresence[i] === record.sp[i]) {
      starMatch++;
    }
  }
  const starScore = starMatch / 14;

  // 2. MingGong match — compare against record.mg (NOT record.sg which is shenGong)
  const recordMingGong = typeof record.mg === 'number' ? record.mg : fallbackMingGong;
  const mingGongMatch = recordMingGong !== undefined && queryFeatures.mingGongBranch === recordMingGong;
  const mingGongScore = mingGongMatch ? 1 : 0;

  // 3. WuxingJu match (bucket already filtered, but double check)
  const wuxingJuMatch = queryFeatures.wuxingJu === (record.jn ? juNameToNumber(record.jn) : -1);
  const wuxingJuScore = wuxingJuMatch ? 1 : 0;

  // 4. SiHua match: count matching sihua stars
  let siHuaMatch = 0;
  for (let i = 0; i < 4; i++) {
    if (queryFeatures.siHua[i] === record.sh[i]) {
      siHuaMatch++;
    }
  }
  const siHuaScore = siHuaMatch / 4;

  // Weighted total
  const totalScore =
    starScore * WEIGHTS.starDistribution +
    mingGongScore * WEIGHTS.mingGong +
    wuxingJuScore * WEIGHTS.wuxingJu +
    siHuaScore * WEIGHTS.siHua;

  const percentage = Math.round(totalScore * 1000) / 10; // one decimal

  return {
    record: typeof record.mg === 'number' || recordMingGong === undefined
      ? record
      : { ...record, mg: recordMingGong },
    score: percentage,
    details: {
      starMatch,
      starTotal: 14,
      mingGongMatch,
      wuxingJuMatch,
      siHuaMatch,
    },
  };
}

/**
 * 在指定桶中搜索最相似的命盘
 */
export function searchBucket(
  queryFeatures: QueryFeatures,
  bucket: CompactRecord[],
  topN: number = 10,
  fallbackMingGong?: number,
): SearchResult[] {
  const limit = Number.isFinite(topN) ? Math.min(Math.max(Math.trunc(topN), 0), 50) : 10;
  if (limit === 0) return [];

  const results: SearchResult[] = [];
  for (const record of bucket) {
    results.push(computeSimilarity(queryFeatures, record, fallbackMingGong));
  }
  // Sort by score descending
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

// ─── 动态六十甲子分桶回退（无本地 similarity-index.json 时即开即用）──

const SYNTH_START_LUNAR_YEAR = 1964; // 甲辰 — 覆盖完整六十甲子 (1964–2023)
const SYNTH_END_LUNAR_YEAR = 2023;   // 癸卯

const synthBucketCache = new Map<string, CompactRecord[]>();
let synthTotalChartsCache: number | null = null;

/** 计算动态六十甲子周期内的真实农历盘总数（用于无预构建索引时的统计展示） */
export function getSynthesizedTotalCharts(): number {
  if (synthTotalChartsCache !== null) return synthTotalChartsCache;
  let totalDays = 0;
  for (let ly = SYNTH_START_LUNAR_YEAR; ly <= SYNTH_END_LUNAR_YEAR; ly++) {
    for (let lm = 1; lm <= 12; lm++) {
      const mObj = LunarMonth.fromYm(ly, lm);
      if (mObj) totalDays += mObj.getDayCount();
    }
  }
  // 每日 12 时辰 × 男女 2 盘
  synthTotalChartsCache = totalDays * 24;
  return synthTotalChartsCache;
}

/**
 * 按需动态生成指定 (命宫地支 × 五行局) 桶的六十甲子命盘索引并缓存。
 * 利用十四主星仅取决于 (五行局, 农历日)、本命四化仅取决于生年天干的确定性规律，
 * 单桶仅需约 40 次排盘调用 + 144 次农历月儒略日换算即可还原约 8,500 条真实公历命盘。
 */
export function synthesizeSimilarityBucket(mingGongBranch: number, wuxingJu: number): CompactRecord[] {
  if (mingGongBranch < 0 || mingGongBranch > 11 || wuxingJu < 2 || wuxingJu > 6) {
    return [];
  }
  const cacheKey = `${mingGongBranch}-${wuxingJu - 2}`;
  const cached = synthBucketCache.get(cacheKey);
  if (cached) return cached;

  const testHour = ((2 - mingGongBranch) % 12 + 12) % 12; // 正月生人落在该命宫所需的时辰支
  const matchingStems = new Set<number>();
  const siHuaByStem = new Map<number, number[]>();
  const spByDay = new Map<number, number[]>();
  let juName = '';

  // 1. 扫描十天干（1984 甲子 .. 1993 癸酉），找出在该命宫产生目标五行局的天干及对应四化
  for (let stem = 0; stem < 10; stem++) {
    const sampleLunarYear = 1984 + stem;
    const mObj = LunarMonth.fromYm(sampleLunarYear, 1);
    if (!mObj) continue;
    const solar = Solar.fromJulianDay(mObj.getFirstJulianDay());
    const chart = generateChart({
      year: solar.getYear(),
      month: solar.getMonth(),
      day: solar.getDay(),
      hour: testHour,
      gender: 'male',
    });
    if (chart.wuxingJu === wuxingJu) {
      matchingStems.add(stem);
      juName = chart.wuxingJuName;
      siHuaByStem.set(stem, extractFeatures(chart).siHua);
    }
  }

  if (matchingStems.size === 0) {
    synthBucketCache.set(cacheKey, []);
    return [];
  }

  // 2. 找一个属于匹配天干的大月（30 天），一次性通过引擎提取初一至三十的十四主星落宫
  outer: for (let ly = SYNTH_START_LUNAR_YEAR; ly <= SYNTH_END_LUNAR_YEAR; ly++) {
    const stem = ((ly - 4) % 10 + 10) % 10;
    if (!matchingStems.has(stem)) continue;
    for (let lm = 1; lm <= 12; lm++) {
      const mObj = LunarMonth.fromYm(ly, lm);
      if (!mObj || mObj.getDayCount() < 30) continue;
      const hour = ((2 + (lm - 1) - mingGongBranch) % 12 + 12) % 12;
      const jd0 = mObj.getFirstJulianDay();
      for (let ld = 1; ld <= 30; ld++) {
        const solar = Solar.fromJulianDay(jd0 + ld - 1);
        const chart = generateChart({
          year: solar.getYear(),
          month: solar.getMonth(),
          day: solar.getDay(),
          hour,
          gender: 'male',
        });
        spByDay.set(ld, extractFeatures(chart).starPresence);
      }
      break outer;
    }
  }

  // 3. 遍历六十甲子匹配年份 × 12 农历月 × 当月天数 × 男女，组装真实公历记录
  const records: CompactRecord[] = [];
  for (let ly = SYNTH_START_LUNAR_YEAR; ly <= SYNTH_END_LUNAR_YEAR; ly++) {
    const stem = ((ly - 4) % 10 + 10) % 10;
    if (!matchingStems.has(stem)) continue;
    const sh = siHuaByStem.get(stem)!;

    for (let lm = 1; lm <= 12; lm++) {
      const mObj = LunarMonth.fromYm(ly, lm);
      if (!mObj) continue;
      const dayCount = mObj.getDayCount();
      const jd0 = mObj.getFirstJulianDay();
      const hour = ((2 + (lm - 1) - mingGongBranch) % 12 + 12) % 12;
      const shenGong = (2 + (lm - 1) + hour) % 12;

      for (let ld = 1; ld <= dayCount; ld++) {
        const sp = spByDay.get(ld);
        if (!sp) continue;
        const solar = Solar.fromJulianDay(jd0 + ld - 1);
        const y = solar.getYear();
        const m = solar.getMonth();
        const d = solar.getDay();
        records.push(
          { y, m, d, h: hour, g: 0, mg: mingGongBranch, sg: shenGong, jn: juName, sp, sh },
          { y, m, d, h: hour, g: 1, mg: mingGongBranch, sg: shenGong, jn: juName, sp, sh },
        );
      }
    }
  }

  synthBucketCache.set(cacheKey, records);
  return records;
}

// ─── 工具函数 ──────────────────────────────────────────────────

function juNameToNumber(name: string): number {
  if (name.includes('水二局')) return 2;
  if (name.includes('木三局')) return 3;
  if (name.includes('金四局')) return 4;
  if (name.includes('土五局')) return 5;
  if (name.includes('火六局')) return 6;
  return -1;
}

export function formatBirthInfo(r: CompactRecord): string {
  const gender = r.g === 0 ? '男' : '女';
  const hourNames = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  return `${r.y}年${r.m}月${r.d}日 ${hourNames[r.h]}时 ${gender}`;
}

export function getStarPresenceDisplay(sp: number[]): string[] {
  const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  return sp.map((branch, i) => {
    if (branch >= 0 && branch <= 11) {
      return `${MAJOR_STARS[i]}@${BRANCHES[branch]}`;
    }
    return null;
  }).filter(Boolean) as string[];
}
