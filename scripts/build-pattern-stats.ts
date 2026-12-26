#!/usr/bin/env npx tsx
/**
 * 格局统计脚本 — 遍历六十甲子 51.8 万命盘，调用升级后的 detectPatterns()（含《紫微斗数全书》卷一四张格表）统计频率
 *
 * 支持两种模式：
 * 1. 默认免大文件模式：利用安星正交分解从 generateChart() 提取星曜母表，先在 50 张随机真实命盘上做
 *    100% 等价性自检断言，再于数秒内完成全部 518,400 盘（60 甲子 × 12 月 × 30 日 × 12 时 × 男女）统计；
 * 2. 若传入 --from-samples 且存在 samples-out/ 目录，则直接流式读取 gzipped JSONL 样本。
 *
 * 用法: npx tsx scripts/build-pattern-stats.ts
 * 输出: public/data/pattern-stats.json
 */

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import * as readline from 'node:readline';
import { LunarMonth, Solar } from 'lunar-javascript';
import { generateChart } from '../lib/ziwei/algorithm';
import { detectPatterns } from '../lib/ziwei/patterns';
import type { Palace, SiHua, Star, ZiweiChart } from '../lib/ziwei/types';

const SAMPLES_DIR = path.resolve(__dirname, '../samples-out');
const OUTPUT_FILE = path.resolve(__dirname, '../public/data/pattern-stats.json');
const BATCH_SIZE = 8;

interface PatternStat {
  name: string;
  level: string;
  description: string;
  count: number;
  percentage: number;
}

interface PatternStatsOutput {
  totalCharts: number;
  processedAt: string;
  processingTimeMs: number;
  patterns: PatternStat[];
  levelCounts: Record<string, number>;
  chartsWithPatterns: number;
  avgPatternsPerChart: number;
  top10: PatternStat[];
}

interface StarPlacement {
  branch: number;
  star: Star;
}

// 按安星参数维度正交划分格局识别所需的全部星曜
const YEAR_JIAZI_STAR_NAMES = new Set([
  '禄存', '擎羊', '陀罗', '天魁', '天钺', '天马',
  '截空', '副截', '旬空', '副旬', '红鸾', '天喜',
  '龙池', '凤阁', '孤辰', '寡宿', '大耗', '天空',
  '天官', '天福', '天哭', '天虚', '华盖', '蜚廉',
]);
const MONTH_STAR_NAMES = new Set([
  '左辅', '右弼', '天刑', '解神', '天巫', '天月', '阴煞',
]);
const YB_HOUR_STAR_NAMES = new Set([
  '火星', '铃星', '文昌', '文曲', '地空', '地劫', '台辅', '封诰',
]);

function cloneStarWithSiHua(template: Star, siHuaMap: Record<string, SiHua>): Star {
  const siHua = siHuaMap[template.name];
  if (siHua) {
    return { ...template, siHua };
  }
  if (template.siHua !== undefined) {
    const copy = { ...template };
    delete copy.siHua;
    return copy;
  }
  return template;
}

function computeFromEngine(): {
  totalCharts: number;
  chartsWithPatterns: number;
  totalPatternHits: number;
  patternCounts: Map<string, { count: number; level: string; description: string }>;
} {
  console.log('🔮 从排盘引擎提取正交安星表（免 5.5GB 外部样本）...');

  // 0. 提取宫名相对命宫的偏移表及宫位排列顺序（保持与 iztro zh-CN 完全一致：寅起顺排）
  const refChart = generateChart({ year: 1984, month: 2, day: 2, hour: 0, gender: 'male' });
  const palaceBranchOrder = refChart.palaces.map(p => p.branch);
  const palaceRoleByOffset = new Array<string>(12);
  for (const p of refChart.palaces) {
    const offset = ((refChart.mingGongBranch - p.branch) % 12 + 12) % 12;
    palaceRoleByOffset[offset] = p.name;
  }

  // 1. 提取六十甲子年系星曜 + 十天干本命四化映射 + (天干, 命宫) → 五行局
  const yearStarsByJiazi: StarPlacement[][] = Array.from({ length: 60 }, () => []);
  const siHuaByStem: Array<Record<string, SiHua>> = Array.from({ length: 10 }, () => ({}));
  const wuxingJuTable: number[][] = Array.from({ length: 10 }, () => new Array<number>(12).fill(2));

  for (let jiazi = 0; jiazi < 60; jiazi++) {
    const ly = 1984 + jiazi; // 1984 = 甲子 (0) .. 2043 = 癸亥 (59)
    const stem = jiazi % 10;
    const mObj = LunarMonth.fromYm(ly, 1)!;
    const sol = Solar.fromJulianDay(mObj.getFirstJulianDay());
    const c = generateChart({
      year: sol.getYear(),
      month: sol.getMonth(),
      day: sol.getDay(),
      hour: 0,
      gender: 'male',
    });

    const placements: StarPlacement[] = [];
    const stemMap: Record<string, SiHua> = {};
    for (const p of c.palaces) {
      for (const s of p.stars) {
        if (s.siHua) stemMap[s.name] = s.siHua;
        if (YEAR_JIAZI_STAR_NAMES.has(s.name)) {
          const clean = { ...s };
          delete clean.siHua;
          placements.push({ branch: p.branch, star: clean });
        }
      }
    }
    yearStarsByJiazi[jiazi] = placements;
    if (jiazi < 10) {
      siHuaByStem[stem] = stemMap;
      for (let h = 0; h < 12; h++) {
        const ch = h === 0 ? c : generateChart({
          year: sol.getYear(),
          month: sol.getMonth(),
          day: sol.getDay(),
          hour: h,
          gender: 'male',
        });
        wuxingJuTable[stem][ch.mingGongBranch] = ch.wuxingJu;
      }
    }
  }

  // 2. 提取十二农历月系星曜（左辅、右弼、天刑等）
  const monthStarsByMonth: StarPlacement[][] = Array.from({ length: 13 }, () => []);
  for (let lm = 1; lm <= 12; lm++) {
    const mObj = LunarMonth.fromYm(1984, lm)!;
    const sol = Solar.fromJulianDay(mObj.getFirstJulianDay());
    const c = generateChart({
      year: sol.getYear(),
      month: sol.getMonth(),
      day: sol.getDay(),
      hour: 0,
      gender: 'male',
    });
    const placements: StarPlacement[] = [];
    for (const p of c.palaces) {
      for (const s of p.stars) {
        if (MONTH_STAR_NAMES.has(s.name)) {
          const clean = { ...s };
          delete clean.siHua;
          placements.push({ branch: p.branch, star: clean });
        }
      }
    }
    monthStarsByMonth[lm] = placements;
  }

  // 3. 提取 (年支 0..11 × 时辰 0..11) 系星曜（火铃、昌曲、空劫等）
  const ybHourStars: StarPlacement[][][] = Array.from(
    { length: 12 },
    () => Array.from({ length: 12 }, () => []),
  );
  for (let yb = 0; yb < 12; yb++) {
    const ly = 1984 + yb; // 1984=子(0) .. 1995=亥(11)
    const mObj = LunarMonth.fromYm(ly, 1)!;
    const sol = Solar.fromJulianDay(mObj.getFirstJulianDay());
    for (let h = 0; h < 12; h++) {
      const c = generateChart({
        year: sol.getYear(),
        month: sol.getMonth(),
        day: sol.getDay(),
        hour: h,
        gender: 'male',
      });
      const placements: StarPlacement[] = [];
      for (const p of c.palaces) {
        for (const s of p.stars) {
          if (YB_HOUR_STAR_NAMES.has(s.name)) {
            const clean = { ...s };
            delete clean.siHua;
            placements.push({ branch: p.branch, star: clean });
          }
        }
      }
      ybHourStars[yb][h] = placements;
    }
  }

  // 4. 提取 (五行局 2..6 × 农历日 1..30) 的十四主星及亮度
  const majorStarsByJuDay: Record<number, StarPlacement[][]> = {};
  for (const ju of [2, 3, 4, 5, 6]) {
    majorStarsByJuDay[ju] = Array.from({ length: 31 }, () => []);
    outer: for (let ly = 1984; ly <= 2043; ly++) {
      const stem = ((ly - 4) % 10 + 10) % 10;
      for (let lm = 1; lm <= 12; lm++) {
        const mObj = LunarMonth.fromYm(ly, lm);
        if (!mObj || mObj.getDayCount() < 30) continue;
        for (let h = 0; h < 12; h++) {
          const mg = ((2 + (lm - 1) - h) % 12 + 12) % 12;
          if (wuxingJuTable[stem][mg] !== ju) continue;
          const jd0 = mObj.getFirstJulianDay();
          for (let ld = 1; ld <= 30; ld++) {
            const sol = Solar.fromJulianDay(jd0 + ld - 1);
            const c = generateChart({
              year: sol.getYear(),
              month: sol.getMonth(),
              day: sol.getDay(),
              hour: h,
              gender: 'male',
            });
            const placements: StarPlacement[] = [];
            for (const p of c.palaces) {
              for (const s of p.stars) {
                if (s.type === 'major') {
                  const clean = { ...s };
                  delete clean.siHua;
                  placements.push({ branch: p.branch, star: clean });
                }
              }
            }
            majorStarsByJuDay[ju][ld] = placements;
          }
          break outer;
        }
      }
    }
  }

  // 组装快速命盘对象
  function assembleChart(jiazi: number, lm: number, ld: number, hour: number): ZiweiChart {
    const stem = jiazi % 10;
    const yb = jiazi % 12;
    const mg = ((2 + (lm - 1) - hour) % 12 + 12) % 12;
    const sg = (2 + (lm - 1) + hour) % 12;
    const ju = wuxingJuTable[stem][mg];
    const shMap = siHuaByStem[stem];

    const palacesByBranch: Palace[] = Array.from({ length: 12 }, (_, branch) => {
      const offset = ((mg - branch) % 12 + 12) % 12;
      return {
        branch,
        stem: 0,
        name: palaceRoleByOffset[offset],
        stars: [],
        isMingGong: branch === mg,
        isShenGong: branch === sg,
      };
    });

    let ziweiPos = 0;
    for (const item of majorStarsByJuDay[ju][ld]) {
      if (item.star.name === '紫微') ziweiPos = item.branch;
      palacesByBranch[item.branch].stars.push(cloneStarWithSiHua(item.star, shMap));
    }
    for (const item of yearStarsByJiazi[jiazi]) {
      palacesByBranch[item.branch].stars.push(cloneStarWithSiHua(item.star, shMap));
    }
    for (const item of monthStarsByMonth[lm]) {
      palacesByBranch[item.branch].stars.push(cloneStarWithSiHua(item.star, shMap));
    }
    for (const item of ybHourStars[yb][hour]) {
      palacesByBranch[item.branch].stars.push(cloneStarWithSiHua(item.star, shMap));
    }

    for (const p of palacesByBranch) {
      const opp = (p.branch + 6) % 12;
      p.oppositeBranch = opp;
      const majors = p.stars.filter(s => s.type === 'major');
      p.isEmpty = majors.length === 0;
      if (p.isEmpty) {
        p.borrowedFromBranch = opp;
        p.borrowedFromName = palacesByBranch[opp].name;
        p.borrowedStars = palacesByBranch[opp].stars.filter(s => s.type === 'major').map(s => s.name);
      }
    }

    const palaces = palaceBranchOrder.map(b => palacesByBranch[b]);

    return {
      birthInfo: { year: 1984 + jiazi, month: lm, day: ld, hour, gender: 'male' },
      lunarInfo: {
        lunarYear: 1984 + jiazi,
        lunarMonth: lm,
        lunarDay: ld,
        yearStem: stem,
        yearBranch: yb,
        isLeapMonth: false,
      },
      mingGongBranch: mg,
      shenGongBranch: sg,
      wuxingJu: ju,
      wuxingJuName: `${ju}局`,
      ziweiPos,
      palaces,
      daXians: [],
      currentAge: 30,
      currentDaXianIndex: 0,
    };
  }

  // 5. 自检：随机抽 50 个非闰月真实公历盘，核验快速组装盘与完整 generateChart() 的 detectPatterns() 输出 100% 一致
  console.log('🧪 执行 50 盘完整引擎等价性自检...');
  let checked = 0;
  for (let i = 0; i < 60 && checked < 50; i++) {
    const jiazi = (i * 7) % 60;
    const ly = 1984 + jiazi;
    const lm = (i % 12) + 1;
    const mObj = LunarMonth.fromYm(ly, lm);
    if (!mObj) continue;
    const ld = Math.min((i * 5) % 30 + 1, mObj.getDayCount());
    const hour = (i * 5) % 12;
    const sol = Solar.fromJulianDay(mObj.getFirstJulianDay() + ld - 1);
    const gender = i % 2 === 0 ? 'male' : 'female';

    const realChart = generateChart({
      year: sol.getYear(),
      month: sol.getMonth(),
      day: sol.getDay(),
      hour,
      gender,
    });
    const fastChart = assembleChart(jiazi, lm, ld, hour);

    const realPatterns = detectPatterns(realChart);
    const fastPatterns = detectPatterns(fastChart);
    assert.deepEqual(
      fastPatterns,
      realPatterns,
      `自检不一致: jiazi=${jiazi}, lm=${lm}, ld=${ld}, hour=${hour}`,
    );
    checked++;
  }
  console.log(`   ✅ ${checked}/${checked} 盘与完整 generateChart() 格局输出逐字一致`);

  // 6. 遍历全部 259,200 组参数（每组男女各 1 盘 = 518,400 盘）
  const patternCounts = new Map<string, { count: number; level: string; description: string }>();
  let totalCharts = 0;
  let chartsWithPatterns = 0;
  let totalPatternHits = 0;

  for (let jiazi = 0; jiazi < 60; jiazi++) {
    for (let lm = 1; lm <= 12; lm++) {
      for (let ld = 1; ld <= 30; ld++) {
        for (let hour = 0; hour < 12; hour++) {
          const chart = assembleChart(jiazi, lm, ld, hour);
          const patterns = detectPatterns(chart);
          totalCharts += 2;
          if (patterns.length > 0) {
            chartsWithPatterns += 2;
            totalPatternHits += patterns.length * 2;
            for (const p of patterns) {
              const existing = patternCounts.get(p.name);
              if (existing) {
                existing.count += 2;
              } else {
                patternCounts.set(p.name, {
                  count: 2,
                  level: p.level,
                  description: p.description,
                });
              }
            }
          }
        }
      }
    }
  }

  return { totalCharts, chartsWithPatterns, totalPatternHits, patternCounts };
}

async function processFile(filePath: string): Promise<{
  totalCharts: number;
  chartsWithPatterns: number;
  totalPatternHits: number;
  patternCounts: Map<string, { count: number; level: string; description: string }>;
}> {
  const patternCounts = new Map<string, { count: number; level: string; description: string }>();
  let totalCharts = 0;
  let chartsWithPatterns = 0;
  let totalPatternHits = 0;

  return new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    const gunzip = zlib.createGunzip();
    const rl = readline.createInterface({ input: stream.pipe(gunzip), crlfDelay: Infinity });

    rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const record = JSON.parse(line);
        const chart = record.chart as ZiweiChart;
        if (!chart || !chart.palaces || (!chart.mingGongBranch && chart.mingGongBranch !== 0)) return;

        totalCharts++;
        const patterns = detectPatterns(chart);
        if (patterns.length > 0) {
          chartsWithPatterns++;
          totalPatternHits += patterns.length;
        }

        for (const p of patterns) {
          const existing = patternCounts.get(p.name);
          if (existing) {
            existing.count++;
          } else {
            patternCounts.set(p.name, { count: 1, level: p.level, description: p.description });
          }
        }
      } catch {
        // skip malformed lines
      }
    });

    rl.on('close', () => resolve({ totalCharts, chartsWithPatterns, totalPatternHits, patternCounts }));
    rl.on('error', reject);
    gunzip.on('error', reject);
    stream.on('error', reject);
  });
}

async function computeFromSamples() {
  const files: string[] = [];
  const years = fs.readdirSync(SAMPLES_DIR).filter(d => d.startsWith('year-')).sort();
  for (const yearDir of years) {
    const yearPath = path.join(SAMPLES_DIR, yearDir);
    if (!fs.statSync(yearPath).isDirectory()) continue;
    const gzFiles = fs.readdirSync(yearPath).filter(f => f.endsWith('.jsonl.gz')).sort();
    for (const f of gzFiles) files.push(path.join(yearPath, f));
  }

  let totalCharts = 0;
  let chartsWithPatterns = 0;
  let totalPatternHits = 0;
  const patternCounts = new Map<string, { count: number; level: string; description: string }>();

  for (let batchStart = 0; batchStart < files.length; batchStart += BATCH_SIZE) {
    const batch = files.slice(batchStart, batchStart + BATCH_SIZE);
    const results = await Promise.all(batch.map(f => processFile(f)));
    for (const result of results) {
      totalCharts += result.totalCharts;
      chartsWithPatterns += result.chartsWithPatterns;
      totalPatternHits += result.totalPatternHits;
      for (const [name, data] of result.patternCounts) {
        const existing = patternCounts.get(name);
        if (existing) existing.count += data.count;
        else patternCounts.set(name, { ...data });
      }
    }
  }
  return { totalCharts, chartsWithPatterns, totalPatternHits, patternCounts };
}

async function main() {
  const startTime = Date.now();
  const useSamples = process.argv.includes('--from-samples') && fs.existsSync(SAMPLES_DIR);

  const { totalCharts, chartsWithPatterns, totalPatternHits, patternCounts } = useSamples
    ? await computeFromSamples()
    : computeFromEngine();

  const elapsed = Date.now() - startTime;

  const sortedPatterns = Array.from(patternCounts.entries())
    .map(([name, data]) => ({
      name,
      level: data.level,
      description: data.description,
      count: data.count,
      percentage: Math.round((data.count / totalCharts) * 10000) / 100,
    }))
    .sort((a, b) => b.count - a.count);

  const levelCounts: Record<string, number> = { excellent: 0, good: 0, neutral: 0, caution: 0 };
  for (const p of sortedPatterns) {
    levelCounts[p.level] = (levelCounts[p.level] || 0) + p.count;
  }

  const output: PatternStatsOutput = {
    totalCharts,
    processedAt: new Date().toISOString(),
    processingTimeMs: elapsed,
    patterns: sortedPatterns,
    levelCounts,
    chartsWithPatterns,
    avgPatternsPerChart: totalCharts > 0 ? Math.round((totalPatternHits / totalCharts) * 100) / 100 : 0,
    top10: sortedPatterns.slice(0, 10),
  };

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf-8');
  console.log(`✅ 格局统计完成: ${totalCharts.toLocaleString()} 命盘, ${sortedPatterns.length} 种格局, 耗时 ${(elapsed / 1000).toFixed(1)}s → ${OUTPUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
