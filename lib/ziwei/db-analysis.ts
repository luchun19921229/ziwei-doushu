import { STAR_IN_FUQI_GU } from './heming-knowledge';

export const TOPIC_LABEL = {
  overview: '命宫总论', personality: '性格', love: '婚恋', career: '事业', wealth: '财运',
  health: '健康', family: '兄弟', children: '子女', move: '迁移', friends: '交友',
  home: '田宅', spirit: '福德', parents: '父母',
};

export type TopicKey = keyof typeof TOPIC_LABEL;

export const TOPIC_PALACE_NAME: Record<TopicKey, string> = {
  overview: '命宫', personality: '命宫', love: '夫妻宫', career: '官禄宫', wealth: '财帛宫',
  health: '疾厄宫', family: '兄弟宫', children: '子女宫', move: '迁移宫', friends: '交友宫',
  home: '田宅宫', spirit: '福德宫', parents: '父母宫',
};

/** 主星属性简介（用于 SEO 页"了解 XX 星"section） */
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

// 仅发布开源资料中有对应内容的专题，其他字段由 getKnowledge 判定为缺失。
export const STAR_DB = Object.fromEntries(
  Object.entries(STAR_BRIEF_SEO).map(([star, mingGong]) => {
    const love = STAR_IN_FUQI_GU[star];
    return [star, {
      mingGong,
      fuQi: love && `**【一句话定调】**${love.summary}
**【核心论断】**${love.spouse_traits}。${love.timing}。
**【命盘依据】**${love.good}。${love.bad}。`,
    }];
  })
);
