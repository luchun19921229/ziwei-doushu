import { buildLocalHemingInterpretation, createLocalSseResponse, validChart } from '@/lib/ziwei/interpret-engine';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!validChart(body?.chartA) || !validChart(body?.chartB) ||
      (body.question !== undefined && typeof body.question !== 'string')) {
    return Response.json({ error: '请检查双方出生信息和合盘问题' }, { status: 400 });
  }
  return createLocalSseResponse(buildLocalHemingInterpretation(body.chartA, body.chartB, body.question?.slice(0, 1000)));
}
