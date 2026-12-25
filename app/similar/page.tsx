'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import BirthForm from '@/components/BirthForm';
import { useTheme } from '@/components/ThemeProvider';
import type { BirthInfo, SiHua, ZiweiChart } from '@/lib/ziwei/types';
import { BRANCHES, STEMS } from '@/lib/ziwei/constants';
import { MAJOR_STARS } from '@/lib/ziwei/similarity';

interface SimilarResult {
  record: {
    y: number;
    m: number;
    d: number;
    h: number;
    g: number;
    mg?: number;
    sg: number;
    jn: string;
    sp: number[];
    sh: number[];
  };
  score: number;
  details: {
    starMatch: number;
    starTotal: number;
    mingGongMatch: boolean;
    wuxingJuMatch: boolean;
    siHuaMatch: number;
  };
}

interface SearchResponse {
  chart: ZiweiChart;
  results: SimilarResult[];
  totalInBucket: number;
  totalCharts: number;
  bucketKey: string;
  indexSource?: 'prebuilt' | 'synthesized';
  queryFeatures: {
    mingGongBranch: number;
    wuxingJu: number;
    wuxingJuName: string;
    starPresence: number[];
    siHua: number[];
  };
  error?: string;
}

const SIHUA_BADGE_CLASS: Record<SiHua, string> = {
  '禄': 'badge-lu',
  '权': 'badge-quan',
  '科': 'badge-ke',
  '忌': 'badge-ji',
};

export default function SimilarPage() {
  const { theme, toggle } = useTheme();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'list' | 'chart'>('list');

  const handleSearch = async (info: BirthInfo) => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch('/api/similar-charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '搜索失败');
      setResult(data);
      setActiveTab('list');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '搜索失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}
    >
      {/* 顶部导航 */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md"
        style={{
          background: 'color-mix(in srgb, var(--bg-0) 90%, transparent)',
          borderBottom: '1px solid var(--bdr)',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="text-base sm:text-lg font-bold tracking-wider shrink-0"
            style={{ color: 'var(--ac)', textDecoration: 'none' }}
          >
            紫微命盘
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={toggle}
              aria-label={theme === 'dark' ? '切换亮色主题' : '切换暗色主题'}
              className="px-2.5 py-1 text-xs rounded-full transition-colors shrink-0"
              style={{
                border: '1px solid var(--ac-bdr)',
                background: 'var(--ac-bg)',
                color: 'var(--ac)',
                cursor: 'pointer',
              }}
            >
              {theme === 'dark' ? '暗色' : '亮色'}
            </button>
            <NavLink href="/">首页</NavLink>
            <NavLink href="/chart">排盘</NavLink>
            <NavLink href="/heatmap">热力图</NavLink>
            <NavLink href="/similar" active>相似搜索</NavLink>
            <NavLink href="/patterns">格局统计</NavLink>
          </div>
        </div>
      </nav>

      <main className="flex-1 pt-20 pb-16 px-4 max-w-6xl w-full mx-auto">
        {/* 标题 */}
        <div className="text-center mb-8">
          <h1
            className="text-2xl sm:text-3xl font-bold mb-2 tracking-wide"
            style={{ color: 'var(--tx-0)' }}
          >
            相似命盘搜索
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--tx-2)' }}>
            输入出生信息，在六十甲子全量命盘空间中检索最相似的命盘
          </p>
          <p className="text-xs mt-1.5" style={{ color: 'var(--tx-3)' }}>
            多维加权算法：十四主星落宫 50% · 命宫地支 25% · 五行局 15% · 本命四化 10%
          </p>
        </div>

        {/* 搜索表单 */}
        <div className="max-w-xl mx-auto mb-10">
          <div
            className="rounded-2xl p-5 sm:p-6"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--bdr)',
              boxShadow: 'var(--sh-sm)',
            }}
          >
            <BirthForm onSubmit={handleSearch} loading={loading} />
          </div>
        </div>

        {/* 加载状态 */}
        {loading && (
          <div className="text-center py-12" role="status">
            <div
              className="inline-block w-8 h-8 border-4 rounded-full animate-spin mb-4"
              style={{
                borderColor: 'var(--ac-bdr)',
                borderTopColor: 'var(--ac)',
              }}
            />
            <p className="text-sm" style={{ color: 'var(--tx-2)' }}>正在检索相似命盘...</p>
          </div>
        )}

        {/* 错误提示（图标+文字，不单靠颜色） */}
        {error && (
          <div
            role="alert"
            className="max-w-xl mx-auto mb-8 p-4 rounded-xl text-center text-sm"
            style={{
              background: 'rgba(168, 50, 40, 0.08)',
              border: '1px solid rgba(168, 50, 40, 0.25)',
              color: 'var(--ji)',
            }}
          >
            <span aria-hidden="true" className="mr-1.5">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {/* 搜索结果 */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            {/* 概览统计 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              <StatCard label="总检索空间" value={result.totalCharts.toLocaleString('zh-CN')} sub="六十甲子命盘" />
              <StatCard label="同桶候选盘" value={result.totalInBucket.toLocaleString('zh-CN')} sub="同命宫 · 同五行局" />
              <StatCard label="返回结果" value={`${result.results.length}`} sub="TOP 相似命盘" />
              <StatCard
                label="最高相似度"
                value={result.results.length > 0 ? `${result.results[0].score}%` : '-'}
                sub={result.indexSource === 'prebuilt' ? '预构建样本索引' : '引擎实时推演索引'}
              />
            </div>

            {/* 查询命盘特征 */}
            <div
              className="rounded-xl p-5 mb-6"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
                boxShadow: 'var(--sh-xs)',
              }}
            >
              <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--tx-0)' }}>
                您的命盘特征
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div>
                  <span style={{ color: 'var(--tx-3)' }}>命宫：</span>
                  <span className="font-medium" style={{ color: 'var(--tx-0)' }}>
                    {BRANCHES[result.queryFeatures.mingGongBranch]}宫
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--tx-3)' }}>五行局：</span>
                  <span className="font-medium" style={{ color: 'var(--tx-0)' }}>
                    {result.queryFeatures.wuxingJuName}
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--tx-3)' }}>身宫：</span>
                  <span className="font-medium" style={{ color: 'var(--tx-0)' }}>
                    {BRANCHES[result.chart.shenGongBranch]}宫
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--tx-3)' }}>紫微星：</span>
                  <span className="font-medium" style={{ color: 'var(--tx-0)' }}>
                    {BRANCHES[result.chart.ziweiPos]}宫
                  </span>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {MAJOR_STARS.map((star, i) => {
                  const branch = result.queryFeatures.starPresence[i];
                  const branchName = branch >= 0 && branch <= 11 ? BRANCHES[branch] : '无';
                  return (
                    <span
                      key={star}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-xs"
                      style={{
                        background: 'var(--ac-bg)',
                        border: '1px solid var(--ac-bdr)',
                        color: 'var(--ac)',
                      }}
                    >
                      {star}→{branchName}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Tab 切换：相似命盘 / 我的命盘（遵循无障碍 tablist + 下划线指示，不单靠颜色） */}
            <div
              role="tablist"
              aria-label="相似命盘结果视图"
              className="flex gap-1 mb-5 overflow-x-auto"
              style={{ borderBottom: '1px solid var(--bdr)' }}
            >
              <TabButton
                id="similar-tab-list"
                selected={activeTab === 'list'}
                onSelect={() => setActiveTab('list')}
              >
                相似命盘 ({result.results.length})
              </TabButton>
              <TabButton
                id="similar-tab-chart"
                selected={activeTab === 'chart'}
                onSelect={() => setActiveTab('chart')}
              >
                我的十二宫详情
              </TabButton>
            </div>

            {/* Panel 1: 相似命盘列表 */}
            <div
              role="tabpanel"
              aria-labelledby="similar-tab-list"
              hidden={activeTab !== 'list'}
            >
              {activeTab === 'list' && (
                <div className="space-y-3">
                  {result.results.map((r, idx) => (
                    <SimilarCard
                      key={`${r.record.y}-${r.record.m}-${r.record.d}-${r.record.h}-${r.record.g}-${idx}`}
                      result={r}
                      rank={idx + 1}
                      queryMingGong={result.queryFeatures.mingGongBranch}
                      queryStarPresence={result.queryFeatures.starPresence}
                    />
                  ))}
                  {result.results.length === 0 && (
                    <div className="text-center py-8 text-sm" style={{ color: 'var(--tx-3)' }}>
                      未找到相似命盘
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Panel 2: 用户命盘十二宫详情 */}
            <div
              role="tabpanel"
              aria-labelledby="similar-tab-chart"
              hidden={activeTab !== 'chart'}
            >
              {activeTab === 'chart' && (
                <div
                  className="rounded-xl p-5"
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--bdr)',
                    boxShadow: 'var(--sh-xs)',
                  }}
                >
                  <h3 className="text-sm font-semibold mb-4" style={{ color: 'var(--tx-0)' }}>
                    十二宫星曜分布
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
                    {result.chart.palaces.map((palace) => (
                      <div
                        key={palace.branch}
                        className="p-3 rounded-lg"
                        style={{
                          background: palace.isMingGong ? 'var(--ac-bg)' : 'var(--bg-1)',
                          border: palace.isMingGong
                            ? '1.5px solid var(--ac)'
                            : '1px solid var(--bdr)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="font-semibold text-sm" style={{ color: 'var(--tx-0)' }}>
                            {palace.name}
                          </span>
                          <span className="font-mono text-xs" style={{ color: 'var(--tx-3)' }}>
                            {STEMS[palace.stem]}{BRANCHES[palace.branch]}
                          </span>
                        </div>
                        {(palace.isMingGong || palace.isShenGong) && (
                          <div className="flex gap-1.5 mb-1.5">
                            {palace.isMingGong && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                style={{
                                  background: 'var(--ac-bg)',
                                  border: '1px solid var(--ac-bdr)',
                                  color: 'var(--ac)',
                                }}
                              >
                                ★ 命宫
                              </span>
                            )}
                            {palace.isShenGong && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                style={{
                                  background: 'rgba(26, 86, 168, 0.08)',
                                  border: '1px solid rgba(26, 86, 168, 0.22)',
                                  color: 'var(--quan)',
                                }}
                              >
                                ◆ 身宫
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {palace.stars.map((star, si) => (
                            <span
                              key={`${star.name}-${si}`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded"
                              style={
                                star.type === 'major'
                                  ? {
                                      background: 'var(--ac-bg)',
                                      border: '1px solid var(--ac-bdr)',
                                      color: 'var(--ac)',
                                      fontWeight: 500,
                                    }
                                  : star.type === 'sha'
                                  ? {
                                      background: 'rgba(168, 50, 40, 0.08)',
                                      border: '1px solid rgba(168, 50, 40, 0.20)',
                                      color: 'var(--ji)',
                                    }
                                  : {
                                      background: 'var(--bg-card)',
                                      border: '1px solid var(--bdr)',
                                      color: 'var(--tx-2)',
                                    }
                              }
                            >
                              <span>{star.name}</span>
                              {star.siHua && (
                                <span
                                  className={`px-1 rounded text-[9px] font-semibold ${SIHUA_BADGE_CLASS[star.siHua]}`}
                                >
                                  {star.siHua}
                                </span>
                              )}
                            </span>
                          ))}
                          {palace.stars.length === 0 && (
                            <span style={{ color: 'var(--tx-3)' }}>空宫</span>
                          )}
                        </div>
                        {palace.daXianAge && (
                          <div className="text-[11px] mt-2" style={{ color: 'var(--tx-3)' }}>
                            大限 {palace.daXianAge[0]}–{palace.daXianAge[1]} 岁
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </main>

      {/* 底部 */}
      <footer
        className="py-6 text-center text-xs"
        style={{
          borderTop: '1px solid var(--bdr)',
          color: 'var(--tx-3)',
        }}
      >
        <p>紫微斗数开源排盘引擎 · 六十甲子命盘特征相似度检索</p>
      </footer>
    </div>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className="px-3 py-1.5 text-xs sm:text-sm rounded-lg transition-colors shrink-0"
      style={{
        textDecoration: 'none',
        background: active ? 'var(--ac-bg)' : 'transparent',
        border: active ? '1px solid var(--ac-bdr)' : '1px solid transparent',
        color: active ? 'var(--ac)' : 'var(--tx-2)',
        fontWeight: active ? 600 : 400,
      }}
    >
      {children}
    </Link>
  );
}

function TabButton({
  id,
  selected,
  onSelect,
  children,
}: {
  id: string;
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className="relative px-4 py-2.5 text-sm transition-colors shrink-0"
      style={{
        background: 'transparent',
        border: 'none',
        color: selected ? 'var(--ac)' : 'var(--tx-2)',
        cursor: 'pointer',
      }}
    >
      {children}
      {selected && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 'auto 0 0',
            borderBottom: '2.5px solid var(--ac)',
          }}
        />
      )}
    </button>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div
      className="rounded-xl p-4 text-center"
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--bdr)',
        boxShadow: 'var(--sh-xs)',
      }}
    >
      <div className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--ac)' }}>
        {value}
      </div>
      <div className="text-xs mt-1" style={{ color: 'var(--tx-2)' }}>
        {label}
      </div>
      {sub && (
        <div className="text-[11px] mt-0.5" style={{ color: 'var(--tx-3)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function SimilarCard({
  result,
  rank,
  queryMingGong,
  queryStarPresence,
}: {
  result: SimilarResult;
  rank: number;
  queryMingGong: number;
  queryStarPresence: number[];
}) {
  const { record: r, score, details } = result;
  const gender = r.g === 0 ? '男' : '女';
  const hourNames = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const mingBranch = typeof r.mg === 'number' ? r.mg : queryMingGong;

  const scoreColor = score >= 80 ? 'var(--lu)' : score >= 60 ? 'var(--ac)' : 'var(--ji)';

  return (
    <div
      className="rounded-xl p-4 transition-shadow"
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--bdr)',
        boxShadow: 'var(--sh-xs)',
      }}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <span
            className="flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm shrink-0"
            style={{
              background: 'var(--ac-bg)',
              border: '1px solid var(--ac-bdr)',
              color: 'var(--ac)',
            }}
          >
            {rank}
          </span>
          <div>
            <div className="font-medium text-sm sm:text-base" style={{ color: 'var(--tx-0)' }}>
              {r.y}年{r.m}月{r.d}日 {hourNames[r.h] ?? '子'}时 · {gender}命
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--tx-3)' }}>
              {r.jn} · {BRANCHES[mingBranch] ?? ''}宫命 · {BRANCHES[r.sg] ?? ''}宫身
            </div>
          </div>
        </div>
        <div className="text-2xl font-bold shrink-0" style={{ color: scoreColor }}>
          {score}
          <span className="text-sm">%</span>
        </div>
      </div>

      {/* 详细匹配指标 */}
      <div className="flex flex-wrap gap-3 text-xs mb-3" style={{ color: 'var(--tx-2)' }}>
        <span style={details.mingGongMatch ? { color: 'var(--lu)', fontWeight: 600 } : undefined}>
          命宫 {details.mingGongMatch ? '✓' : '✗'}
        </span>
        <span style={details.wuxingJuMatch ? { color: 'var(--lu)', fontWeight: 600 } : undefined}>
          五行局 {details.wuxingJuMatch ? '✓' : '✗'}
        </span>
        <span>
          主星同宫 {details.starMatch}/{details.starTotal}
        </span>
        <span>
          四化一致 {details.siHuaMatch}/4
        </span>
      </div>

      {/* 星曜分布（同宫主星加 ✓ 标记，不单靠颜色区分） */}
      <div className="flex flex-wrap gap-1.5">
        {MAJOR_STARS.map((star, i) => {
          const branch = r.sp[i];
          const samePalace = branch >= 0 && branch <= 11 && queryStarPresence[i] === branch;
          return (
            <span
              key={star}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px]"
              style={
                samePalace
                  ? {
                      background: 'rgba(45, 122, 74, 0.10)',
                      border: '1px solid rgba(45, 122, 74, 0.28)',
                      color: 'var(--lu)',
                      fontWeight: 500,
                    }
                  : {
                      background: 'var(--bg-1)',
                      border: '1px solid var(--bdr)',
                      color: 'var(--tx-2)',
                    }
              }
            >
              {samePalace && <span aria-hidden="true">✓</span>}
              <span>{star}{branch < 12 ? `@${BRANCHES[branch]}` : ''}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
