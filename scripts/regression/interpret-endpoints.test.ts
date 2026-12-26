/**
 * 单盘解读 (/api/interpret)、合盘解读 (/api/heming) 与统计数据完整性回归测试：
 * 1. 未配置外部 LLM Key 时，/api/interpret 返回标准 SSE 流（含 **【...】** 分段标题与 [DONE]）；
 * 2. 覆盖总览、感情、健康、单宫点击、四化飞化五类查询分支及非法输入 400 校验；
 * 3. /api/heming 返回双盘互参 SSE 流（含总评、夫妻宫互参、四化飞化与 [DONE]）；
 * 4. 校验重算后的 pattern-stats.json（518,400 盘 · >=100 种格局）与 star-heatmap.json 守恒性。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { POST as interpretPost } from '../../app/api/interpret/route';
import { POST as hemingPost } from '../../app/api/heming/route';
import { POST as generatePost } from '../../app/api/generate/route';
import { getAllKnowledgeRoutes, getKnowledge } from '../../lib/seo/knowledge';
import { generateChart } from '../../lib/ziwei/algorithm';
import { resolveAiProviderConfig } from '../../lib/ziwei/interpret-engine';

async function collectSseText(res: Response): Promise<{ text: string; sawDone: boolean }> {
  assert.ok(res.body, 'SSE 响应应包含可读流');
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
  const raw = await res.text();
  let text = '';
  let sawDone = false;
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data: ')) continue;
    const payload = line.slice(6).trim();
    if (payload === '[DONE]') {
      sawDone = true;
      break;
    }
    const parsed = JSON.parse(payload);
    text += parsed?.delta?.text ?? '';
  }
  return { text, sawDone };
}

async function main() {
  // 确保测试固定走无 Key 确定性本地引擎分支
  const cleanEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    AI_PROVIDER: 'deepseek',
    DEEPSEEK_API_KEY: 'your-deepseek-api-key',
  };
  assert.equal(resolveAiProviderConfig(cleanEnv), null, '占位符 API Key 必须被识别为未配置');
  assert.equal(
    resolveAiProviderConfig({ NODE_ENV: 'test', DEEPSEEK_API_KEY: 'sk-real-secret-token-12345' })?.provider,
    'deepseek',
  );

  const savedDeepseek = process.env.DEEPSEEK_API_KEY;
  const savedMimo = process.env.MIMO_API_KEY;
  const savedOpenai = process.env.OPENAI_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.MIMO_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    const chartA = generateChart({ year: 1992, month: 12, day: 29, hour: 5, gender: 'male' });
    const chartB = generateChart({ year: 1995, month: 8, day: 16, hour: 3, gender: 'female' });

    // 1. /api/interpret 各主题分支
    const prompts = [
      { prompt: '请生成命格总览', expectHeader: '【命格定性】' },
      { prompt: '请深度分析感情婚姻运', expectHeader: '【夫妻宫分析】' },
      { prompt: '请分析健康运势', expectHeader: '【主要风险】' },
      { prompt: '请重点分析【财帛】（主管：财运）', expectHeader: '【宫位定性】' },
      { prompt: '请分析【流年天梁化禄】的飞化影响', expectHeader: '【化禄基本含义】' },
    ];

    for (const item of prompts) {
      const req = new NextRequest('http://localhost/api/interpret', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chart: chartA,
          messages: [{ role: 'user', content: item.prompt }],
        }),
      });
      const res = await interpretPost(req);
      assert.equal(res.status, 200);
      const { text, sawDone } = await collectSseText(res);
      assert.ok(sawDone, 'SSE 流必须以 [DONE] 结束');
      assert.ok(text.includes(item.expectHeader), `缺失预期分段标题 ${item.expectHeader}: ${text.slice(0, 120)}`);
    }

    // 非法输入返回 400
    const badInterpret = await interpretPost(
      new NextRequest('http://localhost/api/interpret', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chart: null }),
      }),
    );
    assert.equal(badInterpret.status, 400);

    // 2. /api/heming 合盘 SSE
    const hemingReq = new NextRequest('http://localhost/api/heming', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chartA, chartB, question: '我们适合一起创业吗？' }),
    });
    const hemingRes = await hemingPost(hemingReq);
    assert.equal(hemingRes.status, 200);
    const hemingStream = await collectSseText(hemingRes);
    assert.ok(hemingStream.sawDone);
    assert.ok(hemingStream.text.includes('【合盘总评】'));
    assert.ok(hemingStream.text.includes('【夫妻宫互参解析】'));
    assert.ok(hemingStream.text.includes('我们适合一起创业吗？'));

    const badHeming = await hemingPost(
      new NextRequest('http://localhost/api/heming', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chartA }),
      }),
    );
    assert.equal(badHeming.status, 400);

    // 3. 统计数据文件守恒校验
    const patternStats = JSON.parse(
      readFileSync(new URL('../../public/data/pattern-stats.json', import.meta.url), 'utf8'),
    );
    assert.equal(patternStats.totalCharts, 518400);
    assert.ok(patternStats.patterns.length >= 100, `升级后格局种类应 >= 100，实际 ${patternStats.patterns.length}`);

    const heatmap = JSON.parse(
      readFileSync(new URL('../../public/data/star-heatmap.json', import.meta.url), 'utf8'),
    );
    assert.equal(heatmap.totalCharts, 518400);
    for (const star of heatmap.stars) {
      assert.equal(heatmap.starTotal[star], 518400, `${star} 总落宫数应守恒为 518,400`);
    }

    // 4. /api/generate 起盘接口与 /knowledge 公开静态路由回归
    const genOk = await generatePost(
      new Request('http://localhost/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ year: 2048, month: 2, day: 29, hour: 0, gender: 'female' }),
      }),
    );
    assert.equal(genOk.status, 200);
    const genChart = await genOk.json();
    assert.equal(genChart.palaces?.length, 12);

    const genBad = await generatePost(
      new Request('http://localhost/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ year: 2025, month: 2, day: 29, hour: 0, gender: 'male' }),
      }),
    );
    assert.equal(genBad.status, 400);

    const knowledgeRoutes = getAllKnowledgeRoutes();
    assert.equal(knowledgeRoutes.length, 28, '14 主星 × (命宫总览 + 感情婚姻) 应生成 28 条有效静态路由');
    assert.ok(getKnowledge('紫微', 'overview').exists);
    assert.ok(getKnowledge('紫微', 'love').exists);

    console.log(`✅ 起盘/解读/合盘接口、知识库路由与统计数据守恒回归通过（${patternStats.patterns.length} 种格局）`);
  } finally {
    if (savedDeepseek !== undefined) process.env.DEEPSEEK_API_KEY = savedDeepseek;
    if (savedMimo !== undefined) process.env.MIMO_API_KEY = savedMimo;
    if (savedOpenai !== undefined) process.env.OPENAI_API_KEY = savedOpenai;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
