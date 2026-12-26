import { NextRequest, NextResponse } from 'next/server';
import {
  buildHemingSystemPrompt,
  buildLocalHemingInterpretation,
  createLocalSseResponse,
  resolveAiProviderConfig,
  streamOpenAiCompatibleSse,
  type ChatMessage,
} from '@/lib/ziwei/interpret-engine';
import type { ZiweiChart } from '@/lib/ziwei/types';

function isValidChart(chart: unknown): chart is ZiweiChart {
  if (!chart || typeof chart !== 'object') return false;
  const c = chart as ZiweiChart;
  return Array.isArray(c.palaces) && c.palaces.length === 12 && Boolean(c.birthInfo);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const chartA = body?.chartA;
    const chartB = body?.chartB;
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 1000) : undefined;

    if (!isValidChart(chartA) || !isValidChart(chartB)) {
      return NextResponse.json({ error: '缺少双方有效命盘数据' }, { status: 400 });
    }

    const fallbackText = buildLocalHemingInterpretation(chartA, chartB, question);
    const providerConfig = resolveAiProviderConfig();

    if (!providerConfig) {
      return createLocalSseResponse(fallbackText);
    }

    const userContent = question
      ? `请按倪海厦《天纪》合盘体系全面分析甲乙双方命盘的匹配度，并重点回答：${question}`
      : '请按倪海厦《天纪》合盘五步法全面分析甲乙双方的缘分匹配度、夫妻宫与福德宫互参、四化飞化及相处建议。';

    const llmMessages: ChatMessage[] = [
      { role: 'system', content: buildHemingSystemPrompt(chartA, chartB) },
      { role: 'user', content: userContent },
    ];

    return await streamOpenAiCompatibleSse(providerConfig, llmMessages, fallbackText);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '合盘分析请求失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
