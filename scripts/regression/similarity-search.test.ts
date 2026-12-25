/**
 * 相似命盘搜索回归测试：
 * 1. 命宫匹配使用 record.mg（命宫地支），不再误与 record.sg（身宫地支）比较；
 * 2. 旧版无 mg 字段的索引记录在传入 fallbackMingGong 时正确回填；
 * 3. topN 负数 / 0 / 超上限边界安全截断；
 * 4. 无预构建 similarity-index.json 时，动态六十甲子分桶与 generateChart 排盘结果逐项一致；
 * 5. /api/similar-charts 路由校验（1900–2050 年份、非法公历日期 400、负数 topN 截断）。
 */

import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../../app/api/similar-charts/route';
import { generateChart } from '../../lib/ziwei/algorithm';
import {
  computeSimilarity,
  extractFeatures,
  getSynthesizedTotalCharts,
  searchBucket,
  synthesizeSimilarityBucket,
  type CompactRecord,
} from '../../lib/ziwei/similarity';

async function main() {
  // 1. 命宫与身宫不同宫时（hour=5 巳时），自身匹配必须得 100%
  const sampleChart = generateChart({
    year: 1992,
    month: 12,
    day: 29,
    hour: 5,
    gender: 'male',
  });
  assert.notEqual(
    sampleChart.mingGongBranch,
    sampleChart.shenGongBranch,
    '测试样本需满足命身异宫，才能检出 mg/sg 混淆 bug',
  );

  const features = extractFeatures(sampleChart);
  const selfRecord: CompactRecord = {
    y: 1992,
    m: 12,
    d: 29,
    h: 5,
    g: 0,
    mg: sampleChart.mingGongBranch,
    sg: sampleChart.shenGongBranch,
    jn: sampleChart.wuxingJuName,
    sp: features.starPresence,
    sh: features.siHua,
  };

  const selfMatch = computeSimilarity(features, selfRecord);
  assert.equal(selfMatch.details.mingGongMatch, true, '命身异宫时自身命宫应匹配');
  assert.equal(selfMatch.score, 100, '自身命盘相似度应为 100%');

  // 2. 旧版无 mg 字段的记录通过 fallbackMingGong 回填
  const legacyRecord: CompactRecord = {
    y: 1992,
    m: 12,
    d: 29,
    h: 5,
    g: 0,
    sg: sampleChart.shenGongBranch,
    jn: sampleChart.wuxingJuName,
    sp: features.starPresence,
    sh: features.siHua,
  };
  const legacyMatch = computeSimilarity(features, legacyRecord, sampleChart.mingGongBranch);
  assert.equal(legacyMatch.details.mingGongMatch, true);
  assert.equal(legacyMatch.record.mg, sampleChart.mingGongBranch);
  assert.equal(legacyMatch.score, 100);

  // 3. searchBucket 对 topN 边界的处理
  const bucket = synthesizeSimilarityBucket(sampleChart.mingGongBranch, sampleChart.wuxingJu);
  assert.ok(bucket.length > 8000, `动态六十甲子单桶记录数异常: ${bucket.length}`);
  assert.equal(searchBucket(features, bucket, -5).length, 0, '负数 topN 不得触发 slice(0, -n)');
  assert.equal(searchBucket(features, bucket, 0).length, 0, 'topN=0 应返回空数组');
  assert.equal(searchBucket(features, bucket, 999).length, 50, 'topN 超出上限应截断到 50');

  // 4. 抽样核验动态分桶记录与 generateChart 排盘特征逐项一致
  const sampleCount = 24;
  for (let i = 0; i < sampleCount; i++) {
    const rec = bucket[Math.floor((i * bucket.length) / sampleCount)];
    const c = generateChart({
      year: rec.y,
      month: rec.m,
      day: rec.d,
      hour: rec.h,
      gender: rec.g === 0 ? 'male' : 'female',
    });
    const f = extractFeatures(c);
    assert.equal(c.mingGongBranch, rec.mg, `命宫不一致: ${JSON.stringify(rec)}`);
    assert.equal(c.shenGongBranch, rec.sg, `身宫不一致: ${JSON.stringify(rec)}`);
    assert.equal(c.wuxingJuName, rec.jn, `五行局不一致: ${JSON.stringify(rec)}`);
    assert.deepEqual(f.starPresence, rec.sp, `十四主星落宫不一致: ${JSON.stringify(rec)}`);
    assert.deepEqual(f.siHua, rec.sh, `本命四化不一致: ${JSON.stringify(rec)}`);
  }

  assert.ok(getSynthesizedTotalCharts() > 500000, '六十甲子总盘数应在 50 万以上');

  // 5. /api/similar-charts 接口端到端回归
  const okReq = new NextRequest('http://localhost/api/similar-charts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: 1992, month: 12, day: 29, hour: 5, gender: 'male', topN: -3 }),
  });
  const okRes = await POST(okReq);
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.results.length, 1, '路由层负数 topN 应截断为至少 1 条');
  assert.equal(okJson.results[0].score, 100, '1992 年盘在 1964–2023 六十甲子索引中应命中 100% 同构盘');

  // 2035 年（上游已放宽至 2050）应正常返回 200
  const futureReq = new NextRequest('http://localhost/api/similar-charts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: 2035, month: 6, day: 15, hour: 6, gender: 'female', topN: 5 }),
  });
  const futureRes = await POST(futureReq);
  assert.equal(futureRes.status, 200);
  const futureJson = await futureRes.json();
  assert.equal(futureJson.results.length, 5);

  // 不存在的公历日期（2025-02-30）应返回 400
  const badDateReq = new NextRequest('http://localhost/api/similar-charts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: 2025, month: 2, day: 30, hour: 3, gender: 'male' }),
  });
  const badDateRes = await POST(badDateReq);
  assert.equal(badDateRes.status, 400);

  console.log(`✅ 相似命盘搜索回归通过（动态单桶 ${bucket.length} 盘，${sampleCount} 盘逐项核对一致）`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
