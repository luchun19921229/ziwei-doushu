import { buildLocalChartInterpretation, createLocalSseResponse, validChart } from '@/lib/ziwei/interpret-engine';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const messages = body?.messages;
  if (!validChart(body?.chart) || !Array.isArray(messages) || messages.at(-1)?.role !== 'user' ||
      !messages.every(m => ['user', 'assistant'].includes(m?.role) &&
        typeof m.content === 'string' && m.content.trim())) {
    return Response.json({ error: '请提供完整命盘和解读问题' }, { status: 400 });
  }
  return createLocalSseResponse(buildLocalChartInterpretation(body.chart, messages.at(-1).content));
}
