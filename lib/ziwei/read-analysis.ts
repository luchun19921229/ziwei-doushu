// A UTF-8 character or SSE record can span several network chunks.
export async function readAnalysis(res: Response, update: (text: string) => void) {
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    throw new Error('解读请求失败');
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let text = '';
  while (true) {
    const { value, done } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split('\n');
    pending = done ? '' : lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      const delta = JSON.parse(data).delta?.text;
      if (typeof delta === 'string') text += delta;
    }
    if (text) update(text);
    if (done) break;
  }
  if (!text) throw new Error('解读内容为空');
}
