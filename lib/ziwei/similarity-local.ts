import { LunarMonth, Solar } from 'lunar-javascript';
import { generateChart } from './algorithm';
import { extractFeatures, type CompactRecord } from './similarity';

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
