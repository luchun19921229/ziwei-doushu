#!/usr/bin/env npx tsx
/**
 * 构建星曜分布热力图数据（支持两种数据源）：
 * 1. 默认免大文件模式：直接基于排盘引擎在六十甲子全空间（60年 × 12月 × 30日 × 12时 × 2性别 = 518,400 盘）精确推演；
 * 2. 若传入 --from-samples 且存在 samples-out/ 目录，则从 gzipped JSONL 样本读取。
 *
 * 输出: public/data/star-heatmap.json
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import * as readline from 'node:readline';
import { LunarMonth, Solar } from 'lunar-javascript';
import { generateChart } from '../lib/ziwei/algorithm';

const SAMPLES_DIR = path.join(process.cwd(), 'samples-out');
const OUTPUT_DIR = path.join(process.cwd(), 'public', 'data');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'star-heatmap.json');

const MAJOR_STARS = [
  '紫微', '天机', '太阳', '武曲', '天同', '廉贞',
  '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军',
];

const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

const PALACE_NAMES = [
  '命宫', '兄弟宫', '夫妻宫', '子女宫', '财帛宫', '疾厄宫',
  '迁移宫', '交友宫', '官禄宫', '田宅宫', '福德宫', '父母宫',
];

type Counts = Record<string, Record<string, number>>;

function computeFromEngine(): { starPalace: Counts; totalCharts: number } {
  console.log('🔮 使用升级后排盘引擎直接推演六十甲子 518,400 命盘主星分布...');

  // 1. 提取 (yearStem 0..9, mingGongBranch 0..11) → wuxingJu (2..6)
  const wuxingJuTable: number[][] = Array.from({ length: 10 }, () => new Array<number>(12).fill(2));
  for (let stem = 0; stem < 10; stem++) {
    const ly = 1984 + stem; // 1984 = 甲子 (stem 0)
    const mObj = LunarMonth.fromYm(ly, 1)!;
    const sol = Solar.fromJulianDay(mObj.getFirstJulianDay());
    for (let hour = 0; hour < 12; hour++) {
      const c = generateChart({
        year: sol.getYear(),
        month: sol.getMonth(),
        day: sol.getDay(),
        hour,
        gender: 'male',
      });
      wuxingJuTable[stem][c.mingGongBranch] = c.wuxingJu;
    }
  }

  // 2. 提取 (wuxingJu 2..6, lunarDay 1..30) → 14 主星所在地支
  // starPosByJuDay[ju][day] = Record<starName, branchName>
  const starPosByJuDay: Record<number, Record<number, Array<[string, string]>>> = {};
  for (const ju of [2, 3, 4, 5, 6]) {
    starPosByJuDay[ju] = {};
    outer: for (let ly = 1984; ly <= 2043; ly++) {
      const stem = ((ly - 4) % 10 + 10) % 10;
      for (let lm = 1; lm <= 12; lm++) {
        const mObj = LunarMonth.fromYm(ly, lm);
        if (!mObj || mObj.getDayCount() < 30) continue;
        for (let hour = 0; hour < 12; hour++) {
          const mg = ((2 + (lm - 1) - hour) % 12 + 12) % 12;
          if (wuxingJuTable[stem][mg] !== ju) continue;
          const jd0 = mObj.getFirstJulianDay();
          for (let ld = 1; ld <= 30; ld++) {
            const sol = Solar.fromJulianDay(jd0 + ld - 1);
            const c = generateChart({
              year: sol.getYear(),
              month: sol.getMonth(),
              day: sol.getDay(),
              hour,
              gender: 'male',
            });
            const pairs: Array<[string, string]> = [];
            for (const p of c.palaces) {
              const bName = BRANCHES[p.branch];
              for (const s of p.stars) {
                if (s.type === 'major' && MAJOR_STARS.includes(s.name)) {
                  pairs.push([s.name, bName]);
                }
              }
            }
            starPosByJuDay[ju][ld] = pairs;
          }
          break outer;
        }
      }
    }
  }

  // 3. 统计六十甲子 (60 年 × 12 月 × 30 日 × 12 时 × 2 性别 = 518,400)
  const starPalace: Counts = {};
  for (const s of MAJOR_STARS) starPalace[s] = {};
  let totalCharts = 0;

  for (let jiazi = 0; jiazi < 60; jiazi++) {
    const stem = jiazi % 10;
    for (let lm = 1; lm <= 12; lm++) {
      for (let hour = 0; hour < 12; hour++) {
        const mg = ((2 + (lm - 1) - hour) % 12 + 12) % 12;
        const ju = wuxingJuTable[stem][mg];
        for (let ld = 1; ld <= 30; ld++) {
          // 男女两盘主星落宫完全相同，各计 1 次（合计 +2）
          totalCharts += 2;
          for (const [starName, branchName] of starPosByJuDay[ju][ld]) {
            starPalace[starName][branchName] = (starPalace[starName][branchName] || 0) + 2;
          }
        }
      }
    }
  }

  return { starPalace, totalCharts };
}

async function processFile(filePath: string, starPalace: Counts, total: { n: number }) {
  return new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    const gunzip = zlib.createGunzip();
    const rl = readline.createInterface({
      input: stream.pipe(gunzip),
      crlfDelay: Infinity,
    });

    rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const record = JSON.parse(line);
        const chart = record.chart;
        if (!chart?.palaces) return;
        total.n++;

        for (const palace of chart.palaces) {
          if (!palace.stars) continue;
          const branchIdx = palace.branch;
          if (branchIdx < 0 || branchIdx > 11) continue;
          const branchName = BRANCHES[branchIdx];

          for (const star of palace.stars) {
            if (MAJOR_STARS.includes(star.name)) {
              if (!starPalace[star.name]) starPalace[star.name] = {};
              starPalace[star.name][branchName] = (starPalace[star.name][branchName] || 0) + 1;
            }
          }
        }
      } catch {
        // skip malformed lines
      }
    });

    rl.on('close', resolve);
    rl.on('error', reject);
    stream.on('error', reject);
  });
}

async function computeFromSamples(): Promise<{ starPalace: Counts; totalCharts: number }> {
  console.log('🔍 扫描 samples-out/ 目录...');
  const files: string[] = [];
  const yearDirs = fs.readdirSync(SAMPLES_DIR).filter(d => d.startsWith('year-'));
  for (const yearDir of yearDirs) {
    const yearPath = path.join(SAMPLES_DIR, yearDir);
    if (!fs.statSync(yearPath).isDirectory()) continue;
    const gzFiles = fs.readdirSync(yearPath)
      .filter(f => f.endsWith('.jsonl.gz'))
      .map(f => path.join(yearPath, f));
    files.push(...gzFiles);
  }
  files.sort();

  const starPalace: Counts = {};
  const total = { n: 0 };
  const BATCH_SIZE = 8;
  for (let i = 0; i < files.length; i += BATCH_SIZE) {
    const batch = files.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(batch.map(f => processFile(f, starPalace, total)));
  }
  return { starPalace, totalCharts: total.n };
}

async function main() {
  const startTime = Date.now();
  const useSamples = process.argv.includes('--from-samples') && fs.existsSync(SAMPLES_DIR);

  const { starPalace, totalCharts } = useSamples
    ? await computeFromSamples()
    : computeFromEngine();

  const starTotal: Record<string, number> = {};
  const palaceTotal: Record<string, number> = {};
  for (const star of MAJOR_STARS) {
    starTotal[star] = 0;
    for (const branch of BRANCHES) {
      const count = starPalace[star]?.[branch] || 0;
      starTotal[star] += count;
      palaceTotal[branch] = (palaceTotal[branch] || 0) + count;
    }
  }

  const output = {
    totalCharts,
    generatedAt: new Date().toISOString(),
    stars: MAJOR_STARS,
    palaces: BRANCHES,
    palaceNames: PALACE_NAMES,
    starPalace,
    starTotal,
    palaceTotal,
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf-8');
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`✅ 热力图构建完成: ${totalCharts.toLocaleString()} 条命盘 (${elapsed}s) → ${OUTPUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
