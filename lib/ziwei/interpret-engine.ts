/**
 * 开源版命盘解读与合盘引擎
 *
 * 1. 当配置了 OpenAI 兼容密钥（DEEPSEEK_API_KEY / MIMO_API_KEY / OPENAI_API_KEY）时，
 *    组装结构化命盘上下文 + 格局知识库，流式转发大模型 SSE 响应；
 * 2. 当未配置密钥（或上游请求失败且尚未输出内容）时，自动降级为确定性本地规则引擎，
 *    基于本盘十二宫、三方四正、借星、庙旺利陷、四化、古典格局库及合盘知识库生成结构化解读。
 */

import { BRANCHES, STEMS } from './constants';
import {
  HEMING_METHODOLOGY,
  MARRIAGE_STARS_BRIEF,
  SIHUA_IN_FUQI_GU,
  STAR_IN_FUQI_GU,
} from './heming-knowledge';
import { detectPatterns, getMingGongSummary } from './patterns';
import type { Palace, SiHua, Star, ZiweiChart } from './types';

export interface AiProviderConfig {
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const PLACEHOLDER_KEYS = new Set([
  '',
  'your-deepseek-api-key',
  'your-api-key',
  'your-openai-api-key',
  'sk-xxx',
]);

function isRealApiKey(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length > 8 && !PLACEHOLDER_KEYS.has(trimmed);
}

/** 从环境变量解析可用的 OpenAI 兼容推理服务配置 */
export function resolveAiProviderConfig(env: NodeJS.ProcessEnv = process.env): AiProviderConfig | null {
  const preferred = (env.AI_PROVIDER || '').trim().toLowerCase();

  if (preferred === 'mimo' && isRealApiKey(env.MIMO_API_KEY) && env.MIMO_BASE_URL) {
    return {
      provider: 'mimo',
      apiKey: env.MIMO_API_KEY.trim(),
      baseUrl: env.MIMO_BASE_URL.trim().replace(/\/+$/, ''),
      model: (env.MIMO_MODEL || 'gpt-4o-mini').trim(),
    };
  }

  if ((preferred === 'openai' || !preferred) && isRealApiKey(env.OPENAI_API_KEY)) {
    return {
      provider: 'openai',
      apiKey: env.OPENAI_API_KEY.trim(),
      baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      model: (env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
    }
  }

  if (isRealApiKey(env.DEEPSEEK_API_KEY)) {
    return {
      provider: 'deepseek',
      apiKey: env.DEEPSEEK_API_KEY.trim(),
      baseUrl: (env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, ''),
      model: (env.DEEPSEEK_MODEL || 'deepseek-chat').trim(),
    };
  }

  if (isRealApiKey(env.MIMO_API_KEY) && env.MIMO_BASE_URL) {
    return {
      provider: 'mimo',
      apiKey: env.MIMO_API_KEY.trim(),
      baseUrl: env.MIMO_BASE_URL.trim().replace(/\/+$/, ''),
      model: (env.MIMO_MODEL || 'gpt-4o-mini').trim(),
    };
  }

  if (isRealApiKey(env.OPENAI_API_KEY)) {
    return {
      provider: 'openai',
      apiKey: env.OPENAI_API_KEY.trim(),
      baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      model: (env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
    };
  }

  return null;
}

const SSE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
};

function encodeSseDelta(encoder: TextEncoder, text: string): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify({ delta: { text } })}\n\n`);
}

/** 将本地生成的解读文本包装为前端 InsightPanel / HemingPage 期望的 SSE 流 */
export function createLocalSseResponse(text: string): Response {
  const encoder = new TextEncoder();
  const paragraphs = text.split(/(\n\n+)/);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of paragraphs) {
        if (chunk) controller.enqueue(encodeSseDelta(encoder, chunk));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}

/** 调用 OpenAI 兼容 /chat/completions 流式接口，若连接失败且未输出内容则自动回退本地规则解读 */
export async function streamOpenAiCompatibleSse(
  config: AiProviderConfig,
  messages: ChatMessage[],
  fallbackText: string,
): Promise<Response> {
  const encoder = new TextEncoder();

  try {
    const upstream = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        stream: true,
        temperature: 0.7,
        messages,
      }),
    });

    if (!upstream.ok || !upstream.body) {
      return createLocalSseResponse(fallbackText);
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let emittedAny = false;
        let pending = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            pending += decoder.decode(value, { stream: true });
            const lines = pending.split('\n');
            pending = lines.pop() ?? '';

            for (const raw of lines) {
              const line = raw.trim();
              if (!line.startsWith('data:')) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload);
                const deltaText: string = parsed?.choices?.[0]?.delta?.content ?? '';
                if (deltaText) {
                  emittedAny = true;
                  controller.enqueue(encodeSseDelta(encoder, deltaText));
                }
              } catch {
                // ignore non-JSON keepalive comments
              }
            }
          }
          if (!emittedAny) {
            controller.enqueue(encodeSseDelta(encoder, fallbackText));
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch {
          if (!emittedAny) {
            controller.enqueue(encodeSseDelta(encoder, fallbackText));
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        }
      },
    });

    return new Response(stream, { headers: SSE_HEADERS });
  } catch {
    return createLocalSseResponse(fallbackText);
  }
}

// ─── 命盘辅助提取函数 ──────────────────────────────────────────

const STAR_CORE_TRAIT: Record<string, string> = {
  '紫微': '帝座统御之星，重格局与尊严，喜左辅右弼拱照，擅长统筹全局与承担核心责任',
  '天机': '智谋机变之星，反应敏锐、善于策划分析与技术钻研，动中求进，忌思虑过重',
  '太阳': '官禄光明之主，重公益名声与照拂他人，庙旺则气度恢弘、贵人显达，落陷则劳心付出',
  '武曲': '正财刚毅之星，执行果决、重实效与财务纪律，宜金融实业与专业技术，感情宜晚成',
  '天同': '福德温润之星，性情谦和、重精神品质与人际和谐，先难后易，适宜服务文化与协调岗位',
  '廉贞': '次桃花与官禄兼备之星，才情敏锐、爱憎分明，守纪律则成行政法务清誉，逢吉化主声名',
  '天府': '南斗财库之主，稳健守成、善于积累与资源调度，抗风险力强，宜管理与稳健经营',
  '太阴': '田宅富足与阴柔之星，心思细腻、重长期积累与不动产配置，庙旺则财福双美',
  '贪狼': '才艺交际与开创欲望之星，多才善变、人脉广博，逢火铃可成突发横发之势，宜以专业立身',
  '巨门': '口才思辨与研究之星，洞察幽微、逻辑严密，宜法律、教研、咨询与传播，借口才专业化是非',
  '天相': '印绶辅佐之星，处事公允、重契约信誉与平衡协调，最宜高阶幕僚、管理与制度把关',
  '天梁': '荫庇清贵之星，正直老成、常逢凶化吉，有医药、教育、监察与顾问之长者风范',
  '七杀': '将星肃杀开创之主，敢闯敢当、逆境愈强，宜开疆拓土、竞争型行业与独立掌印',
  '破军': '先锋破旧立新之星，不甘循规蹈矩，必先经历变局与重构而后大成，宜创新开拓一线',
};

const SIHUA_MEANING: Record<SiHua, string> = {
  '禄': '主顺遂增益、机缘自然汇聚、财禄与人缘加分',
  '权': '主掌权担当、行动力强化、凭专业实力争取主导',
  '科': '主清誉名声、贵人扶助、考试文书与专业口碑顺畅',
  '忌': '主执着考验、能量收敛聚焦，提醒在该宫领域放慢节奏、修心避险',
};

const BRANCH_HEALTH_MAP: Record<number, string> = {
  0: '子位（水 · 胆经旺于子时，关联肾膀胱与泌尿耳部保养，宜亥子时前入睡养阴）',
  1: '丑位（土 · 肝经旺于丑时，关联脾胃肝胆代谢，忌熬夜伤肝血）',
  2: '寅位（木 · 肺经旺于寅时，关联呼吸系统、筋骨与四肢气血舒展）',
  3: '卯位（木 · 大肠经旺于卯时，关联肠道排毒、肝胆疏泄与晨起阳气升发）',
  4: '辰位（土 · 胃经旺于辰时，关联消化脾胃与早餐营养吸收）',
  5: '巳位（火 · 脾经旺于巳时，关联脾胃运化、心血管微循环与思虑耗脾）',
  6: '午位（火 · 心经旺于午时，关联心脏血脉、眼目神志，午间宜小憩养心）',
  7: '未位（土 · 小肠经旺于未时，关联小肠吸收、脾胃湿热与颈肩放松）',
  8: '申位（金 · 膀胱经旺于申时，关联呼吸道、脊柱经络与水分代谢）',
  9: '酉位（金 · 肾经旺于酉时，关联肺肾之气、呼吸咽喉与精气敛藏）',
  10: '戌位（土 · 心包经旺于戌时，关联心神情绪、胃肠津液与晚间减压）',
  11: '亥位（水 · 三焦经旺于亥时，关联内分泌平衡、淋巴水液与睡眠节律）',
};

function normalizePalaceKey(name: string): string {
  const clean = name.replace(/宫$/, '');
  if (clean === '交友') return '仆役';
  return clean;
}

function findPalaceByRole(chart: ZiweiChart, role: string): Palace | undefined {
  const target = normalizePalaceKey(role);
  return chart.palaces.find((p) => normalizePalaceKey(p.name) === target);
}

function getPalaceByBranch(chart: ZiweiChart, branch: number): Palace | undefined {
  const b = ((branch % 12) + 12) % 12;
  return chart.palaces.find((p) => p.branch === b);
}

function formatStarLabel(s: Star): string {
  const bright = s.brightnessRaw ? `(${s.brightnessRaw})` : '';
  const sh = s.siHua ? `[化${s.siHua}]` : '';
  return `${s.name}${bright}${sh}`;
}

function describePalaceStars(chart: ZiweiChart, palace: Palace | undefined): {
  majorNames: string[];
  isBorrowed: boolean;
  headline: string;
  auxSummary: string;
  siHuaList: Array<{ star: string; siHua: SiHua }>;
} {
  if (!palace) {
    return { majorNames: [], isBorrowed: false, headline: '未定位宫位', auxSummary: '无', siHuaList: [] };
  }
  const majors = palace.stars.filter((s) => s.type === 'major');
  const lucky = palace.stars.filter((s) => s.type === 'lucky');
  const sha = palace.stars.filter((s) => s.type === 'sha');
  const siHuaList = palace.stars
    .filter((s): s is Star & { siHua: SiHua } => Boolean(s.siHua))
    .map((s) => ({ star: s.name, siHua: s.siHua }));

  let majorNames = majors.map((s) => s.name);
  let isBorrowed = false;
  let headline = majors.map(formatStarLabel).join('、');

  if (majors.length === 0) {
    isBorrowed = true;
    const opp = getPalaceByBranch(chart, palace.branch + 6);
    const oppMajors = opp ? opp.stars.filter((s) => s.type === 'major') : [];
    majorNames = oppMajors.map((s) => s.name);
    headline = oppMajors.length > 0
      ? `本宫无主星，借对宫（${opp?.name ?? '对宫'}）${oppMajors.map(formatStarLabel).join('、')}`
      : '空宫';
  }

  const auxParts: string[] = [];
  if (lucky.length > 0) auxParts.push(`吉辅：${lucky.map(formatStarLabel).join('、')}`);
  if (sha.length > 0) auxParts.push(`煞曜：${sha.map(formatStarLabel).join('、')}`);

  return {
    majorNames,
    isBorrowed,
    headline,
    auxSummary: auxParts.length > 0 ? auxParts.join('；') : '吉煞平和',
    siHuaList,
  };
}

function getCurrentDaXianSummary(chart: ZiweiChart): string {
  const dx = chart.daXians?.[chart.currentDaXianIndex] ?? chart.daXians?.[0];
  if (!dx) return `当前虚岁约 ${chart.currentAge} 岁，宜结合流年步步为营。`;
  const dxPalace = getPalaceByBranch(chart, dx.palaceBranch);
  const info = describePalaceStars(chart, dxPalace);
  return `当前行至 **${dx.startAge}–${dx.endAge} 岁大限**（落入本命 **${dx.palaceName}** · ${BRANCHES[dx.palaceBranch]}宫，${info.headline}；${info.auxSummary}）。十年重心围绕「${dx.palaceName}」所主领域展开。`;
}

/** 将整张命盘序列化为紧凑可读的系统提示词上下文，供大模型推理使用 */
export function serializeChartContext(chart: ZiweiChart): string {
  const patterns = detectPatterns(chart);
  const bi = chart.birthInfo;
  const li = chart.lunarInfo;
  const header = [
    `性别：${chart.yinYangGender || (bi.gender === 'male' ? '男' : '女')}，排盘公历：${bi.year}-${bi.month}-${bi.day} ${BRANCHES[bi.hour] ?? ''}时`,
    `农历：${STEMS[li.yearStem] ?? ''}${BRANCHES[li.yearBranch] ?? ''}年 ${li.isLeapMonth ? '闰' : ''}${li.lunarMonth}月${li.lunarDay}日，五行局：${chart.wuxingJuName}`,
    `命宫：${BRANCHES[chart.mingGongBranch]}宫，身宫：${BRANCHES[chart.shenGongBranch]}宫，命主：${chart.mingZhu || '—'}，身主：${chart.shenZhu || '—'}，当前年龄：${chart.currentAge}`,
  ].join('\n');

  const palaceLines = chart.palaces.map((p) => {
    const gz = `${STEMS[p.stem] ?? ''}${BRANCHES[p.branch] ?? ''}`;
    const tags = [p.isMingGong ? '命' : '', p.isShenGong ? '身' : '', p.daXianAge ? `${p.daXianAge[0]}-${p.daXianAge[1]}岁` : '']
      .filter(Boolean)
      .join('/');
    const info = describePalaceStars(chart, p);
    return `- ${p.name}(${gz}${tags ? ` · ${tags}` : ''})：${info.headline}｜${info.auxSummary}`;
  }).join('\n');

  const patternLines = patterns.length > 0
    ? patterns.map((p) => `- [${p.level}] ${p.name}（${p.palaces.join('、')}）：${p.description}`).join('\n')
    : '- 无特殊极端格局，以命宫三方四正星性及四化论断';

  return `${header}\n\n【十二宫星曜】\n${palaceLines}\n\n【检出格局】\n${patternLines}`;
}

export function buildSingleChartSystemPrompt(chart: ZiweiChart): string {
  return `你是一位精通倪海厦《天纪》体系与《紫微斗数全书》的紫微斗数命理研究顾问。
请严格依据下方排盘引擎给出的真实宫位、星曜亮度、空宫借星与四化落宫作答，绝不编造盘上不存在的星曜或四化。
输出格式要求：使用形如 **【小节标题】** 独占一行作为分段标题，正文条理清晰、客观中肯、知行合一，给出切实可行的现实建议。

${serializeChartContext(chart)}`;
}

export function buildHemingSystemPrompt(chartA: ZiweiChart, chartB: ZiweiChart): string {
  return `你是一位精通倪海厦《天纪》体系与《紫微斗数全书》的紫微合盘顾问。
请严格依据下方甲乙双方的真实命盘数据，按「命宫与福德宫匹配 → 夫妻宫互参 → 太阳太阴状态 → 本命四化互飞 → 当前大限同步与现实相处建议」展开分析，使用 **【小节标题】** 独占一行分段。

【甲方（A）命盘】
${serializeChartContext(chartA)}

【乙方（B）命盘】
${serializeChartContext(chartB)}

【合盘方法论参考】
${HEMING_METHODOLOGY}`;
}

// ─── 确定性本地规则解读（无 API Key 时自动启用）──────────────

const LOCAL_ENGINE_NOTE = '\n\n**【引擎说明】**\n以上分析由本地开源排盘与《紫微斗数全书》格局规则引擎实时推演生成。如需多轮自由对话推理，可在 `.env.local` 中配置 `DEEPSEEK_API_KEY`（或任意 OpenAI 兼容密钥）。';

export function buildLocalChartInterpretation(chart: ZiweiChart, promptText: string): string {
  const ming = getPalaceByBranch(chart, chart.mingGongBranch);
  const qian = findPalaceByRole(chart, '迁移');
  const cai = findPalaceByRole(chart, '财帛');
  const guan = findPalaceByRole(chart, '官禄');
  const fuqi = findPalaceByRole(chart, '夫妻');
  const fude = findPalaceByRole(chart, '福德');
  const tian = findPalaceByRole(chart, '田宅');
  const jie = findPalaceByRole(chart, '疾厄');

  const mingInfo = describePalaceStars(chart, ming);
  const qianInfo = describePalaceStars(chart, qian);
  const caiInfo = describePalaceStars(chart, cai);
  const guanInfo = describePalaceStars(chart, guan);
  const patterns = detectPatterns(chart);
  const summary = getMingGongSummary(chart);

  const allNatalSiHua: Array<{ palace: string; star: string; siHua: SiHua }> = [];
  for (const p of chart.palaces) {
    for (const s of p.stars) {
      if (s.siHua) allNatalSiHua.push({ palace: p.name, star: s.name, siHua: s.siHua });
    }
  }

  // 1) 四化专项点击：包含「请分析【...化X】的飞化影响」
  const siHuaMatch = promptText.match(/请分析【(大限|流年|本命)?(.+?)化(禄|权|科|忌)】/);
  if (siHuaMatch) {
    const scope = siHuaMatch[1] || '运限';
    const starName = siHuaMatch[2];
    const sh = siHuaMatch[3] as SiHua;
    const starPalace = chart.palaces.find((p) => p.stars.some((s) => s.name === starName));
    const opp = starPalace ? getPalaceByBranch(chart, starPalace.branch + 6) : undefined;
    const tri1 = starPalace ? getPalaceByBranch(chart, starPalace.branch + 4) : undefined;
    const tri2 = starPalace ? getPalaceByBranch(chart, starPalace.branch + 8) : undefined;

    return [
      `**【化${sh}基本含义】**`,
      `在紫微斗数体系中，**化${sh}**${SIHUA_MEANING[sh]}。**${starName}**本身具有「${STAR_CORE_TRAIT[starName] ?? '辅曜引动关键气机'}」的底色，叠加上${scope}化${sh}后，该星的能量被显著激活。`,
      '',
      `**【落宫影响】**`,
      `**${starName}化${sh}**当前落在本命盘的 **${starPalace?.name ?? '对应宫位'}**（${starPalace ? BRANCHES[starPalace.branch] + '宫' : ''}），直接牵动该宫所主的现实事务。${sh === '忌' ? '化忌并非绝路，而是提示此处不可急躁强求，越从容守正越能化险为夷。' : '吉化入宫，宜顺势把握该领域出现的新契机与资源支持。'}`,
      '',
      `**【三方四正飞化路径】**`,
      `该宫与对宫 **${opp?.name ?? '对宫'}** 形成直冲照映，并与三合宫 **${tri1?.name ?? '三合宫'}**、**${tri2?.name ?? '三合宫'}** 联动成局，四宫一荣俱荣、一动俱动。`,
      '',
      `**【当前运势影响】**`,
      getCurrentDaXianSummary(chart),
      '',
      `**【实际建议】**`,
      sh === '忌'
        ? `在 **${starPalace?.name ?? '该宫'}** 与对宫 **${opp?.name ?? '对宫'}** 相关决策上以稳代进、留足余量，重大契约或关系节点多做复核。`
        : `可围绕 **${starPalace?.name ?? '该宫'}** 主动布局，将 **${starName}** 的专业长处转化为可落地的阶段成果。`,
    ].join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 2) 单宫点击：包含「请重点分析【XX】」
  const palaceClickMatch = promptText.match(/请重点分析【(.+?)】/);
  if (palaceClickMatch) {
    const targetPalace = findPalaceByRole(chart, palaceClickMatch[1]);
    if (targetPalace) {
      const pInfo = describePalaceStars(chart, targetPalace);
      const opp = getPalaceByBranch(chart, targetPalace.branch + 6);
      const tri1 = getPalaceByBranch(chart, targetPalace.branch + 4);
      const tri2 = getPalaceByBranch(chart, targetPalace.branch + 8);
      const traits = pInfo.majorNames.map((n) => `**${n}**：${STAR_CORE_TRAIT[n] ?? ''}`).join('；');

      return [
        `**【宫位定性】**`,
        `**${targetPalace.name}**坐落于 **${STEMS[targetPalace.stem]}${BRANCHES[targetPalace.branch]}宫**${targetPalace.daXianAge ? `（对应 ${targetPalace.daXianAge[0]}–${targetPalace.daXianAge[1]} 岁大限）` : ''}，主星配置为 **${pInfo.headline}**，${pInfo.auxSummary}。`,
        '',
        `**【主星解读】**`,
        traits || '本宫与对宫皆以辅曜气机为主，可塑性极高，随运限流转而灵活显象。',
        '',
        `**【三方四正联动】**`,
        `对宫 **${opp?.name ?? ''}**（${describePalaceStars(chart, opp).headline}）直接照入本宫；三合会照 **${tri1?.name ?? ''}**（${describePalaceStars(chart, tri1).headline}）与 **${tri2?.name ?? ''}**（${describePalaceStars(chart, tri2).headline}），共同决定该领域的外部助力与上限。`,
        '',
        `**【实际建议】**`,
        pInfo.siHuaList.some((x) => x.siHua === '忌')
          ? `本宫带有化忌考验，处理 **${targetPalace.name}** 议题宜降低预期、守住底线，用长期耐心化解短期执念。`
          : `顺应 **${pInfo.majorNames.join('、') || '对宫借星'}** 的星性节奏经营 **${targetPalace.name}**，借三方吉辅之力稳步推进。`,
      ].join('\n') + LOCAL_ENGINE_NOTE;
    }
  }

  // 3) 感情婚姻专项
  if (promptText.includes('感情婚姻') || promptText.includes('夫妻宫分析') || /结婚|恋爱|婚姻|桃花|配偶|另一半/.test(promptText)) {
    const fqInfo = describePalaceStars(chart, fuqi);
    const fdInfo = describePalaceStars(chart, fude);
    const primaryStar = fqInfo.majorNames[0];
    const fqKnowledge = primaryStar ? STAR_IN_FUQI_GU[primaryStar] : undefined;
    const fqSiHuaNotes = fqInfo.siHuaList
      .map((x) => `**${x.star}化${x.siHua}**：${SIHUA_IN_FUQI_GU[`化${x.siHua}` as keyof typeof SIHUA_IN_FUQI_GU] ?? ''}`)
      .join('；');

    return [
      `**【感情格局】**`,
      `夫妻宫坐 **${fuqi ? BRANCHES[fuqi.branch] : ''}宫**（${fqInfo.headline}；${fqInfo.auxSummary}）。${fqKnowledge ? fqKnowledge.summary + '。' : '感情互动重在对宫官禄与福德心境的协调。'}`,
      '',
      `**【夫妻宫分析】**`,
      fqKnowledge
        ? `配偶与互动特质：${fqKnowledge.spouse_traits}。\n吉象参考：${fqKnowledge.good}。\n需防之处：${fqKnowledge.bad}。${fqKnowledge.ni_quote ? `\n《天纪》提示：「${fqKnowledge.ni_quote}」` : ''}`
        : `夫妻宫为空宫借星，感情形态易受外部环境与双方事业阶段牵引，宜以理性沟通建立稳定共识。`,
      fqSiHuaNotes ? `本宫四化：${fqSiHuaNotes}` : '',
      '',
      `**【三方联动】**`,
      `看婚姻须夫妻宫与福德宫同参：本盘 **福德宫** 为 **${fdInfo.headline}**（${fdInfo.auxSummary}），**官禄宫** 为 **${guanInfo.headline}**，**迁移宫** 为 **${qianInfo.headline}**，共同决定亲密关系的长期相处底色。`,
      '',
      `**【当前大限感情运】**`,
      getCurrentDaXianSummary(chart),
      '',
      `**【实际建议】**`,
      fqKnowledge?.timing ?? '感情经营宜先稳住福德宫心态，求同存异，避免把事业压力带入家庭沟通。',
    ].filter(Boolean).join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 4) 事业专项
  if (promptText.includes('分析事业运') || promptText.includes('官禄宫分析') || /事业|工作|职业|创业|升职|跳槽/.test(promptText)) {
    const careerTraits = guanInfo.majorNames.map((n) => `**${n}**（${STAR_CORE_TRAIT[n] ?? ''}）`).join('；');
    const hasShaPoLang = guanInfo.majorNames.some((n) => ['七杀', '破军', '贪狼'].includes(n));
    return [
      `**【事业格局】**`,
      `官禄宫坐 **${guan ? BRANCHES[guan.branch] : ''}宫**（${guanInfo.headline}；${guanInfo.auxSummary}），${hasShaPoLang ? '属开创闯荡型格局，宜在变化、业务拓展或独立项目中建功' : '属专业深耕与制度协同型格局，宜依托平台、口碑与体系化积累晋升'}。`,
      '',
      `**【官禄宫分析】**`,
      careerTraits || '官禄宫借对宫夫妻宫星曜为用，事业发展与外部合作、伴侣或核心搭档支持息息相关。',
      '',
      `**【财帛宫联动】**`,
      `财帛宫为 **${caiInfo.headline}**（${caiInfo.auxSummary}），与命宫 **${mingInfo.headline}** 构成命财官铁三角，决定收入转化方式。`,
      '',
      `**【当前大限事业运】**`,
      getCurrentDaXianSummary(chart),
      '',
      `**【实际建议】**`,
      patterns.length > 0
        ? `结合本盘核心格局 **${patterns.slice(0, 3).map((p) => p.name).join('、')}**，聚焦主业壁垒，顺应大限宫位节奏稳扎稳打。`
        : '围绕命官两宫主星所长的专业赛道持续深耕，重长期复利而轻短期投机。',
    ].join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 5) 财运专项
  if (promptText.includes('分析财运') || promptText.includes('财帛宫分析') || /财运|赚钱|理财|投资|买房|财富/.test(promptText)) {
    const tianInfo = describePalaceStars(chart, tian);
    const fudeInfo = describePalaceStars(chart, fude);
    return [
      `**【财运格局】**`,
      `财帛宫坐 **${cai ? BRANCHES[cai.branch] : ''}宫**（${caiInfo.headline}；${caiInfo.auxSummary}），田宅财库为 **${tianInfo.headline}**。`,
      '',
      `**【财帛宫分析】**`,
      caiInfo.majorNames.map((n) => `**${n}**：${STAR_CORE_TRAIT[n] ?? ''}`).join('；') || '财帛宫借对宫福德宫星曜，求财极度依赖专业眼光、判断力与精神状态的稳定。',
      '',
      `**【田宅宫（财库）】**`,
      `田宅宫（${tian ? BRANCHES[tian.branch] : ''}宫）主资产沉淀与置业根基：${tianInfo.headline}（${tianInfo.auxSummary}）；对宫福德（${fudeInfo.headline}）决定消费与守财心态。`,
      '',
      `**【当前大限财运】**`,
      getCurrentDaXianSummary(chart),
      '',
      `**【理财建议】**`,
      caiInfo.siHuaList.some((x) => x.siHua === '忌') || tianInfo.siHuaList.some((x) => x.siHua === '忌')
        ? '财库线见化忌提醒：现金流宜留足安全垫，忌高杠杆担保与冲动合伙，优先配置稳健实物或刚需资产。'
        : '先以财帛宫对应专业打开现金流，再按周期分批转入田宅稳健资产，做到攻守兼备。',
    ].join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 6) 健康专项
  if (promptText.includes('分析健康运势') || promptText.includes('疾厄宫主星') || /健康|身体|疾病|养生|睡眠/.test(promptText)) {
    const jieInfo = describePalaceStars(chart, jie);
    const branchHealth = jie ? BRANCH_HEALTH_MAP[jie.branch] : '';
    return [
      `**【疾厄宫主星】**`,
      `疾厄宫坐 **${jie ? BRANCHES[jie.branch] : ''}宫**（${jieInfo.headline}；${jieInfo.auxSummary}）。`,
      '',
      `**【主要风险】**`,
      `结合子午流注与十二地支藏象，本盘疾厄落 **${branchHealth}**。${jieInfo.siHuaList.some((x) => x.siHua === '忌') ? '宫内见化忌，提示体质敏感处易因长期劳累或情绪郁结而显象，宜定期体检。' : '平时注意劳逸均衡，避免过劳透支先天元气。'}`,
      '',
      `**【大限健康走势】**`,
      getCurrentDaXianSummary(chart),
      '',
      `**【预防建议】**`,
      `顺应子午流注作息：重点护持 **${jie ? BRANCHES[jie.branch] : ''}位** 对应经络脏腑，保证子午两时睡眠休养，以适度运动疏通气血。`,
    ].join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 7) 性格专项
  if (promptText.includes('解析性格特质') || promptText.includes('命宫主星性格')) {
    return [
      `**【命宫主星性格】**`,
      `命宫坐 **${BRANCHES[chart.mingGongBranch]}宫**（${mingInfo.headline}；${mingInfo.auxSummary}），核心关键词：**${summary.keywords.join('、') || '灵活多变'}**。${mingInfo.majorNames.map((n) => STAR_CORE_TRAIT[n] ?? '').join('；')}`,
      '',
      `**【三方性格综合】**`,
      `身宫落 **${BRANCHES[chart.shenGongBranch]}宫**（后天行为重心），配合官禄 **${guanInfo.headline}**、财帛 **${caiInfo.headline}**、迁移 **${qianInfo.headline}**，形成内外兼顾的行事风格。`,
      '',
      `**【人际关系模式】**`,
      `迁移宫（${qianInfo.headline}）展现你在外界的第一印象与社交气场，仆役宫（${describePalaceStars(chart, findPalaceByRole(chart, '仆役')).headline}）提示平辈合作与交友边界。`,
      '',
      `**【优势与人生课题】**`,
      allNatalSiHua.length > 0
        ? `生年四化分布于：${allNatalSiHua.map((x) => `${x.palace}${x.star}化${x.siHua}`).join('、')}。善用禄权科所在宫位之天赋，放下化忌宫位之得失执念，即是知命用命之道。`
        : '善用三方吉星之助力，在变动中保持内心定力。',
    ].join('\n') + LOCAL_ENGINE_NOTE;
  }

  // 8) 默认：命格总览 & 通用提问回答
  const topPatternsText = patterns.length > 0
    ? patterns.slice(0, 5).map((p) => `· **${p.name}**（${p.palaces.join('、')}）：${p.description}`).join('\n')
    : '· 本盘无极端偏枯之格，以命宫与三方四正主星庙旺四化稳步论断。';

  return [
    `**【命格定性】**`,
    `**${chart.yinYangGender || (chart.birthInfo.gender === 'male' ? '男命' : '女命')} · ${chart.wuxingJuName}**，命宫立于 **${BRANCHES[chart.mingGongBranch]}宫**（${mingInfo.headline}），身宫立于 **${BRANCHES[chart.shenGongBranch]}宫**，属于「**${summary.nature}**」底色（特质：**${summary.keywords.join('、') || '借星明志'}**）。`,
    '',
    `**【主星解读】**`,
    mingInfo.majorNames.map((n) => `**${n}**：${STAR_CORE_TRAIT[n] ?? ''}`).join('\n') || '命宫无主星，借对宫迁移主星入命，一生机遇多在外地、远方或广阔舞台中打开。',
    '',
    `**【三方四正与格局】**`,
    `财帛宫 **${caiInfo.headline}** ｜ 官禄宫 **${guanInfo.headline}** ｜ 迁移宫 **${qianInfo.headline}**。\n本盘检出格局（共 ${patterns.length} 项）：\n${topPatternsText}`,
    '',
    `**【当前大限】**`,
    getCurrentDaXianSummary(chart),
    '',
    `**【优势与注意】**`,
    allNatalSiHua.length > 0
      ? `本命生年四化：**${allNatalSiHua.map((x) => `${x.palace}·${x.star}化${x.siHua}`).join('，')}**。禄权科落宫是你天生的顺风抓手，化忌落宫则是需要修心沉淀、不急不躁的人生功课。`
      : '顺应三方四正主星长处深耕专业，行稳致远。',
  ].join('\n') + LOCAL_ENGINE_NOTE;
}

export function buildLocalHemingInterpretation(
  chartA: ZiweiChart,
  chartB: ZiweiChart,
  question?: string,
): string {
  const mingA = describePalaceStars(chartA, getPalaceByBranch(chartA, chartA.mingGongBranch));
  const mingB = describePalaceStars(chartB, getPalaceByBranch(chartB, chartB.mingGongBranch));
  const fuqiA = describePalaceStars(chartA, findPalaceByRole(chartA, '夫妻'));
  const fuqiB = describePalaceStars(chartB, findPalaceByRole(chartB, '夫妻'));
  const fudeA = describePalaceStars(chartA, findPalaceByRole(chartA, '福德'));
  const fudeB = describePalaceStars(chartB, findPalaceByRole(chartB, '福德'));

  const aFuqiMatchesBMing = fuqiA.majorNames.filter((s) => mingB.majorNames.includes(s));
  const bFuqiMatchesAMing = fuqiB.majorNames.filter((s) => mingA.majorNames.includes(s));

  let matchHeadline = '互补磨合之缘（三星半 · 需主动经营沟通）';
  if (aFuqiMatchesBMing.length > 0 && bFuqiMatchesAMing.length > 0) {
    matchHeadline = `双向互映 · 天作之合（五星良配：甲夫妻见${aFuqiMatchesBMing.join('、')}应乙命宫，乙夫妻见${bFuqiMatchesAMing.join('、')}应甲命宫）`;
  } else if (aFuqiMatchesBMing.length > 0 || bFuqiMatchesAMing.length > 0) {
    const hit = aFuqiMatchesBMing.length > 0
      ? `甲方夫妻宫主星（${aFuqiMatchesBMing.join('、')}）恰好对应乙方命宫`
      : `乙方夫妻宫主星（${bFuqiMatchesAMing.join('、')}）恰好对应甲方命宫`;
    matchHeadline = `单向呼应 · 正缘相吸（四星良配：${hit}）`;
  }

  // 四化飞化互参：甲方四化星落在乙方何宫、乙方四化星落在甲方何宫
  const flyNotes: string[] = [];
  for (const p of chartA.palaces) {
    for (const s of p.stars) {
      if (s.siHua === '禄' || s.siHua === '科' || s.siHua === '忌') {
        const targetInB = chartB.palaces.find((pb) => pb.stars.some((sb) => sb.name === s.name));
        if (targetInB) {
          flyNotes.push(`甲方生年 **${s.name}化${s.siHua}** 落入乙方 **${targetInB.name}**`);
        }
      }
    }
  }
  for (const p of chartB.palaces) {
    for (const s of p.stars) {
      if (s.siHua === '禄' || s.siHua === '科' || s.siHua === '忌') {
        const targetInA = chartA.palaces.find((pa) => pa.stars.some((sa) => sa.name === s.name));
        if (targetInA) {
          flyNotes.push(`乙方生年 **${s.name}化${s.siHua}** 落入甲方 **${targetInA.name}**`);
        }
      }
    }
  }

  // 婚恋桃花辅星检查
  const marriageHighlights: string[] = [];
  for (const [label, chart] of [['甲方', chartA], ['乙方', chartB]] as const) {
    for (const role of ['命宫', '夫妻']) {
      const pal = findPalaceByRole(chart, role);
      if (!pal) continue;
      for (const st of pal.stars) {
        if (MARRIAGE_STARS_BRIEF[st.name]) {
          marriageHighlights.push(`${label}${pal.name}见 **${st.name}**（${MARRIAGE_STARS_BRIEF[st.name]}）`);
        }
      }
    }
  }

  const lines = [
    `**【合盘总评】**`,
    `**匹配定性**：${matchHeadline}。\n甲方为 **${chartA.wuxingJuName} · ${BRANCHES[chartA.mingGongBranch]}宫命**（${mingA.headline}），乙方为 **${chartB.wuxingJuName} · ${BRANCHES[chartB.mingGongBranch]}宫命**（${mingB.headline}）。`,
    '',
    `**【命宫与福德宫双宫联参】**`,
    `《天纪》论婚姻首重「夫妻宫与福德宫同看」：\n· 甲方福德宫：${fudeA.headline}（${fudeA.auxSummary}）\n· 乙方福德宫：${fudeB.headline}（${fudeB.auxSummary}）\n双方精神价值观与处事节奏若能在福德层面互相体谅，关系方能历久弥新。`,
    '',
    `**【夫妻宫互参解析】**`,
    `· 甲方夫妻宫（${fuqiA.headline}）：${fuqiA.majorNames[0] && STAR_IN_FUQI_GU[fuqiA.majorNames[0]] ? STAR_IN_FUQI_GU[fuqiA.majorNames[0]].summary : '借对宫星性协调互动'}。\n· 乙方夫妻宫（${fuqiB.headline}）：${fuqiB.majorNames[0] && STAR_IN_FUQI_GU[fuqiB.majorNames[0]] ? STAR_IN_FUQI_GU[fuqiB.majorNames[0]].summary : '借对宫星性协调互动'}。${marriageHighlights.length > 0 ? `\n· 婚恋辅曜：${marriageHighlights.slice(0, 4).join('；')}。` : ''}`,
    '',
    `**【生年四化飞化互参】**`,
    flyNotes.length > 0
      ? `${flyNotes.join('；')}。化禄、化科落入对方命宫/夫妻/福德/财官主互相滋养扶持；化忌落入处则是双方最容易产生执念与摩擦的议题，需提前约定沟通边界。`
      : '双方四化分布均衡，无明显激烈对冲。',
    '',
    `**【当前大限与相处建议】**`,
    `· 甲方：${getCurrentDaXianSummary(chartA)}\n· 乙方：${getCurrentDaXianSummary(chartB)}`,
    question?.trim()
      ? `\n针对您关心的问题「**${question.trim()}**」：建议结合双方当前大限重心，发挥各自命官主星所长（甲方重 **${mingA.majorNames.join('、') || '灵活应变'}**、乙方重 **${mingB.majorNames.join('、') || '灵活应变'}**），分工明确、少争对错而多看共同目标。`
      : '相处之道在于尊重彼此命宫主星的先天禀赋差异，遇化忌宫位议题多给空间与耐心。',
  ];

  return lines.join('\n') + LOCAL_ENGINE_NOTE;
}
