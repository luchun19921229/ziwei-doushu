/**
 * lib/ziwei/db-analysis —— 开源占位版（论断内容库不在开源范围）
 *
 * 线上完整版包含 14 主星 × 13 宫位语境的详细命理论断（一句话定调 / 核心论断 /
 * 命盘依据 / 经典出处），属于核心内容、不随排盘引擎开源。此文件仅保留 SEO
 * 知识页框架所需的「类型 + 宫位/主题标签」（紫微斗数通用术语，非独有内容），
 * 论断内容库 STAR_DB 置空 —— 因此知识库详情页会生成 0 条静态路由。
 *
 * 排盘内核（安星算法、四化、格局识别、古籍原文）完全开放，
 * 见 lib/ziwei 下的 algorithm.ts / patterns.ts / sihua.ts 等。
 */

import { STAR_IN_FUQI_GU } from './heming-knowledge';

export type TopicKey =
  | 'overview' | 'personality' | 'love' | 'career' | 'wealth' | 'health'
  | 'family' | 'children' | 'move' | 'friends' | 'home' | 'spirit' | 'parents';

// iztro zh-CN 宫位名：命宫保留「宫」字，其余无「宫」字，「交友」在 iztro 里叫「仆役」
export const TOPIC_PALACE_NAME: Record<TopicKey, string> = {
  overview:    '命宫',
  personality: '命宫',
  love:        '夫妻',
  career:      '官禄',
  wealth:      '财帛',
  health:      '疾厄',
  family:      '兄弟',
  children:    '子女',
  move:        '迁移',
  friends:     '仆役',
  home:        '田宅',
  spirit:      '福德',
  parents:     '父母',
};

export const TOPIC_LABEL: Record<TopicKey, string> = {
  overview:    '命格总览',
  personality: '性格特质',
  love:        '感情婚姻',
  career:      '事业职业',
  wealth:      '财富运势',
  health:      '健康状况',
  family:      '兄弟合伙',
  children:    '子女缘分',
  move:        '迁移外出',
  friends:     '人际贵人',
  home:        '田宅不动产',
  spirit:      '精神福德',
  parents:     '父母长辈',
};

/** 主星属性简介（用于 SEO 页"了解 XX 星"section 与命宫总览） */
export const STAR_BRIEF_SEO: Record<string, string> = {
  '紫微': '紫微为帝星，主尊贵，化气为尊。落命主有领导气场、宜大平台高位。',
  '天机': '天机为智慧星，主善变机灵，化气为善。落命主聪明机变、宜辅佐策划。',
  '太阳': '太阳为男贵星，主名誉公务，化气为贵。落命主光明磊落、宜公职名声。',
  '武曲': '武曲为财星，主刚毅果决，化气为财。落命主理财能力强、宜实业金融。',
  '天同': '天同为福星，主温和享乐，化气为福。落命主性情温和、有福气。',
  '廉贞': '廉贞为次桃花星，文武兼备，化气为囚。落命主多才多艺、感情丰富。',
  '天府': '天府为南帝守财星，主稳重保守，化气为令。落命主品行端正、善守财库。',
  '太阴': '太阴为月亮富贵星，主田宅富贵，化气为富。落命主感情细腻、女命最吉。',
  '贪狼': '贪狼为桃花欲望星，多才多社交，化气为桃花。落命主多才艺、社交广。',
  '巨门': '巨门为是非口才星，主辩论传媒，化气为暗。落命主口才好、宜律师教师。',
  '天相': '天相为印星辅佐，主忠厚老实，化气为印。落命主品行端正、宜行政法务。',
  '天梁': '天梁为老人星荫星，善逢凶化吉，化气为荫。落命主慈悲善良、宜法律医学。',
  '七杀': '七杀为将星，主孤独果决冒险，化气为肃杀。落命主刚毅果决、宜军警创业。',
  '破军': '破军为破坏创新星，主六亲缘薄，化气为耗。落命主开创变动、宜技术专长。',
};

/**
 * 开源版知识库：聚合本仓库已公开的主星命宫简介与夫妻宫古典断语，
 * 确保 /knowledge 与静态详情路由可正常构建与访问；未公开专题保持缺省。
 */
export const STAR_DB: Record<string, unknown> = Object.fromEntries(
  Object.entries(STAR_BRIEF_SEO).map(([star, mingGong]) => {
    const love = STAR_IN_FUQI_GU[star];
    const chuchu = love?.ni_quote ? `\n**【经典出处】**${love.ni_quote}` : '';
    return [
      star,
      {
        mingGong,
        fuQi:
          love &&
          `**【一句话定调】**${love.summary}\n**【核心论断】**${love.spouse_traits}。${love.timing}。\n**【命盘依据】**${love.good}。${love.bad}。${chuchu}`,
      },
    ];
  }),
);
