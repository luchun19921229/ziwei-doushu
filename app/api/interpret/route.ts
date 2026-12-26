import { NextRequest, NextResponse } from 'next/server';
import {
  buildLocalChartInterpretation,
  buildSingleChartSystemPrompt,
  createLocalSseResponse,
  resolveAiProviderConfig,
  streamOpenAiCompatibleSse,
  type ChatMessage,
} from '@/lib/ziwei/interpret-engine';
import type { ZiweiChart } from '@/lib/ziwei/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const chart = body?.chart as ZiweiChart | undefined;
    const rawMessages: unknown[] = Array.isArray(body?.messages) ? body.messages : [];

    if (!chart || !Array.isArray(chart.palaces) || chart.palaces.length !== 12 || !chart.birthInfo) {
      return NextResponse.json({ error: '无效的命盘数据' }, { status: 400 });
    }

    const sanitizedMessages: ChatMessage[] = rawMessages
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
          Boolean(
            m &&
              typeof m === 'object' &&
              ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
              typeof (m as { content?: unknown }).content === 'string' &&
              (m as { content: string }).content.trim().length > 0,
          ),
      )
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

    const lastUserPrompt =
      [...sanitizedMessages].reverse().find((m) => m.role === 'user')?.content ?? '请生成命格总览';

    const fallbackText = buildLocalChartInterpretation(chart, lastUserPrompt);
    const providerConfig = resolveAiProviderConfig();

    if (!providerConfig) {
      return createLocalSseResponse(fallbackText);
    }

    const llmMessages: ChatMessage[] = [
      { role: 'system', content: buildSingleChartSystemPrompt(chart) },
      ...(sanitizedMessages.length > 0
        ? sanitizedMessages
        : [{ role: 'user' as const, content: lastUserPrompt }]),
    ];

    return await streamOpenAiCompatibleSse(providerConfig, llmMessages, fallbackText);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '解读请求失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
