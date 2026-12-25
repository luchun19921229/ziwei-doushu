import { NextRequest, NextResponse } from 'next/server';
import { generateChart } from '@/lib/ziwei/algorithm';
import { BIRTH_YEAR_MAX, BIRTH_YEAR_MIN, isBirthYearInRange } from '@/lib/ziwei/birth-year';
import {
  extractFeatures,
  getSynthesizedTotalCharts,
  searchBucket,
  synthesizeSimilarityBucket,
  type CompactRecord,
  type SearchResult,
  type SimilarityIndex,
} from '@/lib/ziwei/similarity';
import type { BirthInfo } from '@/lib/ziwei/types';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

// Module-level async cache for the optional prebuilt similarity index
let indexPromise: Promise<SimilarityIndex | null> | null = null;

async function loadPrebuiltIndex(): Promise<SimilarityIndex | null> {
  if (!indexPromise) {
    const filePath = path.join(process.cwd(), 'public', 'data', 'similarity-index.json');
    indexPromise = fs.readFile(filePath, 'utf-8')
      .then((raw) => {
        const parsed = JSON.parse(raw) as SimilarityIndex;
        return parsed;
      })
      .catch((err: NodeJS.ErrnoException) => {
        if (err?.code === 'ENOENT') {
          return null;
        }
        indexPromise = null;
        throw err;
      });
  }
  return indexPromise;
}

function isValidGregorianDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (body.year === undefined || body.month === undefined || body.day === undefined || body.hour === undefined) {
      return NextResponse.json(
        { error: '缺少必要的出生信息' },
        { status: 400 }
      );
    }

    const year = Number(body.year);
    const month = Number(body.month);
    const day = Number(body.day);
    const hour = Number(body.hour);

    if (!isBirthYearInRange(year)) {
      return NextResponse.json(
        { error: `出生年份需在 ${BIRTH_YEAR_MIN}–${BIRTH_YEAR_MAX} 之间` },
        { status: 400 },
      );
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: '月份必须在 1–12 之间' }, { status: 400 });
    }
    if (!isValidGregorianDate(year, month, day)) {
      return NextResponse.json({ error: '公历日期不存在，请检查年月日' }, { status: 400 });
    }
    if (!Number.isInteger(hour) || hour < 0 || hour > 11) {
      return NextResponse.json({ error: '时辰必须在 0–11 之间' }, { status: 400 });
    }
    if (body.gender !== undefined && body.gender !== 'male' && body.gender !== 'female') {
      return NextResponse.json({ error: '性别参数无效' }, { status: 400 });
    }

    const birthInfo: BirthInfo = {
      year,
      month,
      day,
      hour,
      gender: body.gender === 'female' ? 'female' : 'male',
      name: typeof body.name === 'string' ? body.name : undefined,
      province: typeof body.province === 'string' ? body.province : undefined,
      city: typeof body.city === 'string' ? body.city : undefined,
      longitude: typeof body.longitude === 'number' ? body.longitude : undefined,
    };

    // 1. Generate the user's chart
    const chart = generateChart(birthInfo);

    // 2. Extract features from the generated chart
    const features = extractFeatures(chart);

    // 3. Load prebuilt index if present; otherwise dynamically synthesize the matching 60-Jiazi bucket
    const juIdx = chart.wuxingJu - 2; // 2→0, 3→1, ..., 6→4
    const bucketKey = `${chart.mingGongBranch}-${juIdx}`;
    const prebuiltIndex = await loadPrebuiltIndex();

    let bucket: CompactRecord[] | undefined;
    let totalCharts: number;
    let indexSource: 'prebuilt' | 'synthesized';

    if (prebuiltIndex) {
      bucket = prebuiltIndex.buckets[bucketKey];
      totalCharts = prebuiltIndex.totalCharts;
      indexSource = 'prebuilt';
    } else {
      bucket = synthesizeSimilarityBucket(chart.mingGongBranch, chart.wuxingJu);
      totalCharts = getSynthesizedTotalCharts();
      indexSource = 'synthesized';
    }

    if (!bucket || bucket.length === 0) {
      return NextResponse.json({
        chart,
        results: [],
        totalInBucket: 0,
        totalCharts,
        indexSource,
        message: '未找到同类型的命盘数据',
      });
    }

    // 4. Search the bucket for most similar charts with safe bounds (1..50)
    const rawTopN = Number(body.topN);
    const topN = Number.isFinite(rawTopN)
      ? Math.min(Math.max(Math.trunc(rawTopN), 1), 50)
      : 10;
    const results: SearchResult[] = searchBucket(features, bucket, topN, chart.mingGongBranch);

    return NextResponse.json({
      chart,
      results,
      totalInBucket: bucket.length,
      totalCharts,
      bucketKey,
      indexSource,
      queryFeatures: {
        mingGongBranch: features.mingGongBranch,
        wuxingJu: chart.wuxingJu,
        wuxingJuName: chart.wuxingJuName,
        starPresence: features.starPresence,
        siHua: features.siHua,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error('Similar charts error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
