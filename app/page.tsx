import Link from 'next/link';
import Glyph from '@/components/Glyph';
import FamousCharts from '@/components/home/FamousCharts';

const tiles = [
  ['/chart','chart','我的十二宫','从出生时空出发，读懂六个维度的自己。','开始排盘'],
  ['/heming','pair','CP 与搭子','对照两张星盘，看看彼此的相处节奏。','双人合盘'],
  ['/similar','search','寻找同频星盘','在约 51 万份推算样本中，找一找相似的星曜组合。','匹配星盘'],
  ['/knowledge','book','十四主星图鉴','从紫微到破军，翻阅 28 篇专题。','认识主星'],
  ['/heatmap','grid','星曜分布热力','看看主星常落在哪一宫。','打开热力图'],
  ['/library','scroll','古籍原典','按关键词查找原文，直达章节。','检索古籍'],
] as const;

function Orbit() {
  return <svg className="orbit" viewBox="0 0 380 250" aria-hidden="true" fill="none">
    <defs><linearGradient id="moon" x2="1" y2="1"><stop stopColor="white"/><stop offset=".55" stopColor="#f8d7e9"/><stop offset="1" stopColor="#c9b6f5"/></linearGradient></defs>
    <g transform="rotate(-22 190 125)" stroke="currentColor">
      <circle cx="190" cy="125" r="116" strokeDasharray="1 6"/>
      <circle cx="190" cy="125" r="98" opacity=".35"/>
      <ellipse cx="190" cy="125" rx="178" ry="42"/>
      <circle cx="190" cy="125" r="70" fill="url(#moon)" stroke="white"/>
      <path d="M12 125a178 42 0 0 0 356 0" stroke="white" strokeWidth="3"/>
      {Array.from({length:12},(_,i) => <circle key={i} transform={`rotate(${30*i} 190 125)`} cx="190" cy="27" r={i%3 ? 3 : 7} fill={i%3 ? 'white' : 'url(#moon)'}/>)}
    </g>
    {[ [64,64,12],[205,101,23],[234,78,8],[310,178,15] ].map(([x,y,r]) => <path key={x} transform={`translate(${x} ${y}) scale(${r})`} d="M0 -1Q0 0 1 0Q0 0 0 1Q0 0 -1 0Q0 0 0 -1" fill="white" stroke="currentColor" strokeWidth=".06"/>)}
  </svg>;
}

export default function Home() {
  return <main className="journal">
    <section className="intro">
      <div><small>十二宫星图人格　 /　 ZIWEI JOURNAL</small>
        <h1>紫微星盘实验室</h1>
        <p>本地星盘引擎　·　秒级排盘　·　历史记录保存在本机</p>
      </div><Orbit/>
    </section>
    <section className="tiles" aria-label="探索星图">
      {tiles.map(([url,icon,title,description,action]) =>
        <Link href={url} key={url}>
          <Glyph name={icon} size={30}/><h2>{title}</h2><p>{description}</p>
          <b>{action}<Glyph name="arrow"/></b>
        </Link>)}
    </section>
    <Link href="/patterns" className="more">查看格局统计 <Glyph name="arrow"/></Link>
    <FamousCharts/>
    <footer>仅供文化学习与娱乐参考　<Link href="/privacy">隐私政策</Link>　<Link href="/terms">服务条款</Link></footer>
  </main>;
}
