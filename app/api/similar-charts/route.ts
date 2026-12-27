import { NextRequest, NextResponse } from 'next/server';
import { generateChart } from '@/lib/ziwei/algorithm';
import { extractFeatures, searchBucket, type SimilarityIndex, type SearchResult } from '@/lib/ziwei/similarity';
import type { BirthInfo } from '@/lib/ziwei/types';
import { getSynthesizedTotalCharts, synthesizeSimilarityBucket } from '@/lib/ziwei/similarity-local';
import * as fs from 'fs';
import * as path from 'path';

// Module-level cache for the similarity index
let indexCache: SimilarityIndex | null = null;

async function loadIndex(): Promise<SimilarityIndex | null> {
  if (indexCache) return indexCache;

  const filePath = path.join(process.cwd(), 'public', 'data', 'similarity-index.json');
  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }

  const raw = await fs.promises.readFile(filePath, 'utf-8');
  indexCache = JSON.parse(raw) as SimilarityIndex;
  console.log(`📂 已加载相似度索引: ${indexCache.totalCharts.toLocaleString()} 条, ${indexCache.bucketCount} 个桶`);
  return indexCache;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    // Basic validation
    if (!body?.year || !body.month || !body.day || body.hour === undefined) {
      return NextResponse.json(
        { error: '缺少必要的出生信息' },
        { status: 400 }
      );
    }

    const birthInfo: BirthInfo = {
      year: Number(body.year),
      month: Number(body.month),
      day: Number(body.day),
      hour: Number(body.hour),
      gender: body.gender === 'female' ? 'female' : 'male',
      name: body.name,
      province: body.province,
      city: body.city,
      longitude: body.longitude,
    };

    // Validate ranges (reject NaN and non-integer inputs)
    if (!Number.isInteger(birthInfo.year) || birthInfo.year < 1900 || birthInfo.year > 2100) {
      return NextResponse.json({ error: '出生年份超出合理范围' }, { status: 400 });
    }
    if (!Number.isInteger(birthInfo.month) || birthInfo.month < 1 || birthInfo.month > 12) {
      return NextResponse.json({ error: '月份必须在1-12之间' }, { status: 400 });
    }
    if (!Number.isInteger(birthInfo.day) || birthInfo.day < 1 || birthInfo.day > new Date(Date.UTC(birthInfo.year, birthInfo.month, 0)).getUTCDate()) {
      return NextResponse.json({ error: '日期必须在1-31之间' }, { status: 400 });
    }
    if (!Number.isInteger(birthInfo.hour) || birthInfo.hour < 0 || birthInfo.hour > 11) {
      return NextResponse.json({ error: '时辰必须在0-11之间' }, { status: 400 });
    }

    // 1. Generate the user's chart
    const chart = generateChart(birthInfo);

    // 2. Load the similarity index
    const index = await loadIndex();

    // 3. Extract features from the generated chart
    const features = extractFeatures(chart);

    // 4. Find the matching bucket
    const juIdx = chart.wuxingJu - 2; // 2→0, 3→1, ..., 6→4
    const bucketKey = `${chart.mingGongBranch}-${juIdx}`;
    const bucket = index ? index.buckets[bucketKey] ?? []
      : synthesizeSimilarityBucket(chart.mingGongBranch, chart.wuxingJu);

    // 5. Search the bucket for most similar charts
    const rawTopN = Number(body.topN);
    const topN = Math.max(1, Math.min(Number.isFinite(rawTopN) && rawTopN > 0 ? Math.floor(rawTopN) : 10, 50));
    const results: SearchResult[] = searchBucket(features, bucket, topN, chart.mingGongBranch);

    return NextResponse.json({
      chart,
      results,
      totalInBucket: bucket.length,
      totalCharts: index?.totalCharts ?? getSynthesizedTotalCharts(),
      synthesized: !index,
      bucketKey,
      queryFeatures: {
        mingGongBranch: features.mingGongBranch,
        wuxingJu: chart.wuxingJu,
        wuxingJuName: chart.wuxingJuName,
        starPresence: features.starPresence,
        siHua: features.siHua,
      },
    });
  } catch {
    return NextResponse.json({ error: '搜索暂时不可用，请稍后重试' }, { status: 500 });
  }
}
