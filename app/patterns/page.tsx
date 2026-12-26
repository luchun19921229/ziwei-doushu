'use client';

import { useState, useEffect, useMemo } from 'react';
import SiteSubNav from '@/components/SiteSubNav';
import { useTheme } from '@/components/ThemeProvider';

interface PatternStat {
  name: string;
  level: string;
  description: string;
  count: number;
  percentage: number;
}

interface PatternStatsData {
  totalCharts: number;
  processedAt: string;
  processingTimeMs: number;
  patterns: PatternStat[];
  levelCounts: Record<string, number>;
  chartsWithPatterns: number;
  avgPatternsPerChart: number;
  top10: PatternStat[];
}

const LEVEL_CONFIG: Record<string, { label: string; tokenColor: string; softBg: string; softBorder: string; badge: string }> = {
  excellent: {
    label: '上格',
    tokenColor: 'var(--ac)',
    softBg: 'var(--ac-bg)',
    softBorder: 'var(--ac-bdr)',
    badge: '★',
  },
  good: {
    label: '中吉',
    tokenColor: 'var(--lu)',
    softBg: 'rgba(45, 122, 74, 0.09)',
    softBorder: 'rgba(45, 122, 74, 0.25)',
    badge: '●',
  },
  neutral: {
    label: '中性',
    tokenColor: 'var(--quan)',
    softBg: 'rgba(26, 86, 168, 0.09)',
    softBorder: 'rgba(26, 86, 168, 0.25)',
    badge: '◆',
  },
  caution: {
    label: '凶格',
    tokenColor: 'var(--ji)',
    softBg: 'rgba(168, 50, 40, 0.09)',
    softBorder: 'rgba(168, 50, 40, 0.25)',
    badge: '▲',
  },
};

export default function PatternsPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [data, setData] = useState<PatternStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [expandedPattern, setExpandedPattern] = useState<string | null>(null);

  useEffect(() => {
    fetch('/data/pattern-stats.json')
      .then((r) => {
        if (!r.ok) throw new Error('数据加载失败');
        return r.json();
      })
      .then((d: PatternStatsData) => {
        setData(d);
        setLoading(false);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : '加载失败');
        setLoading(false);
      });
  }, []);

  const filteredPatterns = useMemo(() => {
    if (!data) return [];
    const q = query.trim();
    return data.patterns.filter((p) => {
      if (filter !== 'all' && p.level !== filter) return false;
      if (q && !p.name.includes(q) && !p.description.includes(q)) return false;
      return true;
    });
  }, [data, filter, query]);

  const maxCount = useMemo(() => {
    if (!filteredPatterns.length) return 1;
    return Math.max(...filteredPatterns.map((p) => p.count), 1);
  }, [filteredPatterns]);

  const totalLevelCount = useMemo(() => {
    if (!data) return 1;
    return Object.values(data.levelCounts).reduce((a, b) => a + b, 0) || 1;
  }, [data]);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}
    >
      <SiteSubNav current="patterns" />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 pt-10 pb-16">
        {/* Header */}
        <div className="text-center mb-10">
          <h1
            className={`grad-text ${isDark ? 'grad-text-dark' : 'grad-text-light'} text-3xl sm:text-4xl font-bold mb-2.5`}
          >
            格局统计分析
          </h1>
          {data ? (
            <>
              <p className="text-sm sm:text-base" style={{ color: 'var(--tx-2)' }}>
                基于 {data.totalCharts.toLocaleString('zh-CN')} 张六十甲子命盘 · 识别出{' '}
                {data.patterns.length} 种经典与《全书》格表格局
              </p>
              <p className="text-xs mt-1.5" style={{ color: 'var(--tx-3)' }}>
                统计更新于 {new Date(data.processedAt).toLocaleDateString('zh-CN')} · 引擎推演耗时{' '}
                {(data.processingTimeMs / 1000).toFixed(1)}s
              </p>
            </>
          ) : (
            <p className="text-sm" style={{ color: 'var(--tx-2)' }}>
              《紫微斗数全书》与古典赋文严格条件下的六十甲子全空间格局分布
            </p>
          )}
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-20" role="status">
            <div
              className="animate-spin w-10 h-10 border-4 rounded-full mb-4"
              style={{ borderColor: 'var(--ac-bdr)', borderTopColor: 'var(--ac)' }}
            />
            <p className="text-sm" style={{ color: 'var(--tx-2)' }}>加载格局统计数据中...</p>
          </div>
        )}

        {!loading && (error || !data) && (
          <div
            role="alert"
            className="max-w-lg mx-auto text-center py-10 px-6 rounded-xl"
            style={{
              background: 'rgba(168, 50, 40, 0.08)',
              border: '1px solid rgba(168, 50, 40, 0.25)',
              color: 'var(--ji)',
            }}
          >
            <p className="text-base font-medium mb-2">
              <span aria-hidden="true">⚠️ </span>
              {error || '数据未找到'}
            </p>
            <p className="text-xs" style={{ color: 'var(--tx-2)' }}>
              请运行 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-2)' }}>npx tsx scripts/build-pattern-stats.ts</code>
            </p>
          </div>
        )}

        {data && (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-8">
              <StatCard label="总命盘数" value={data.totalCharts.toLocaleString('zh-CN')} sub="六十甲子全集" />
              <StatCard
                label="命中格局命盘"
                value={data.chartsWithPatterns.toLocaleString('zh-CN')}
                sub={`${((data.chartsWithPatterns / data.totalCharts) * 100).toFixed(2)}% 覆盖率`}
              />
              <StatCard label="平均命中格局" value={`${data.avgPatternsPerChart.toFixed(2)}`} sub="个 / 盘" />
              <StatCard label="检出格局种类" value={`${data.patterns.length}`} sub="含《全书》卷一格表" />
            </div>

            {/* Level Distribution */}
            <section
              className="rounded-2xl p-5 sm:p-6 mb-8"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
                boxShadow: 'var(--sh-xs)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <h2 className="text-lg font-bold" style={{ color: 'var(--tx-0)' }}>
                  格局级别筛选与分布
                </h2>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索格局名或断语..."
                  aria-label="搜索格局"
                  className="input-base"
                  style={{ maxWidth: '240px', padding: '7px 12px', fontSize: '13px' }}
                />
              </div>

              <div className="flex flex-wrap gap-2 mb-6">
                <button
                  type="button"
                  aria-pressed={filter === 'all'}
                  onClick={() => setFilter('all')}
                  className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors"
                  style={{
                    background: filter === 'all' ? 'var(--ac-bg)' : 'var(--bg-1)',
                    border: filter === 'all' ? '1.5px solid var(--ac)' : '1px solid var(--bdr)',
                    color: filter === 'all' ? 'var(--ac)' : 'var(--tx-2)',
                    cursor: 'pointer',
                  }}
                >
                  全部 ({data.patterns.length})
                </button>
                {Object.entries(LEVEL_CONFIG).map(([key, cfg]) => {
                  const active = filter === key;
                  const levelPatternCount = data.patterns.filter((p) => p.level === key).length;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(key)}
                      className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors"
                      style={{
                        background: active ? cfg.softBg : 'var(--bg-1)',
                        border: active ? `1.5px solid ${cfg.tokenColor}` : '1px solid var(--bdr)',
                        color: active ? cfg.tokenColor : 'var(--tx-2)',
                        cursor: 'pointer',
                      }}
                    >
                      <span aria-hidden="true" className="mr-1">{cfg.badge}</span>
                      {cfg.label} ({levelPatternCount}种 · {(data.levelCounts[key] || 0).toLocaleString('zh-CN')}次)
                    </button>
                  );
                })}
              </div>

              {/* Level bar chart */}
              <div className="space-y-2.5">
                {Object.entries(LEVEL_CONFIG).map(([key, cfg]) => {
                  const count = data.levelCounts[key] || 0;
                  const pct = (count / totalLevelCount) * 100;
                  return (
                    <div key={key} className="flex items-center gap-3">
                      <span className="w-16 text-xs sm:text-sm font-medium shrink-0" style={{ color: cfg.tokenColor }}>
                        <span aria-hidden="true" className="mr-1">{cfg.badge}</span>
                        {cfg.label}
                      </span>
                      <div
                        className="flex-1 rounded-full h-5 overflow-hidden"
                        style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(pct, 0.5)}%`, backgroundColor: cfg.tokenColor }}
                        />
                      </div>
                      <span
                        className="w-28 sm:w-32 text-right text-xs font-mono shrink-0"
                        style={{ color: 'var(--tx-2)' }}
                      >
                        {count.toLocaleString('zh-CN')} ({pct.toFixed(1)}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* All Patterns Frequency List */}
            <section
              className="rounded-2xl p-5 sm:p-6 mb-8"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
                boxShadow: 'var(--sh-xs)',
              }}
            >
              <h2 className="text-lg font-bold mb-1" style={{ color: 'var(--tx-0)' }}>
                格局出现频率排行
                {filter !== 'all' && (
                  <span className="text-xs font-normal ml-2" style={{ color: 'var(--tx-3)' }}>
                    （当前筛选：{LEVEL_CONFIG[filter]?.label}，共 {filteredPatterns.length} 种）
                  </span>
                )}
              </h2>
              <p className="text-xs mb-4" style={{ color: 'var(--tx-3)' }}>
                点击任意格局行可展开或收起古籍断语详情
              </p>

              <div className="space-y-1.5">
                {filteredPatterns.map((p) => {
                  const cfg = LEVEL_CONFIG[p.level] || LEVEL_CONFIG.neutral;
                  const barWidth = (p.count / maxCount) * 100;
                  const isExpanded = expandedPattern === p.name;
                  return (
                    <div key={p.name}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedPattern(isExpanded ? null : p.name)}
                        className="w-full flex items-center gap-2.5 sm:gap-3 rounded-lg px-2.5 py-2 text-left transition-colors"
                        style={{
                          background: isExpanded ? 'var(--bg-1)' : 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          className="w-28 sm:w-40 text-xs sm:text-sm font-medium shrink-0 truncate"
                          style={{ color: 'var(--tx-0)' }}
                          title={p.name}
                        >
                          <span aria-hidden="true" className="mr-1" style={{ color: cfg.tokenColor }}>
                            {cfg.badge}
                          </span>
                          {p.name}
                        </span>
                        <div
                          className="flex-1 rounded-full h-5 overflow-hidden"
                          style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-500 flex items-center justify-end pr-2"
                            style={{
                              width: `${Math.max(barWidth, 2)}%`,
                              backgroundColor: cfg.tokenColor,
                              opacity: 0.85,
                            }}
                          >
                            {barWidth > 12 && (
                              <span className="text-[10px] font-mono font-semibold text-white">
                                {p.percentage}%
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className="w-24 sm:w-28 text-right text-xs font-mono shrink-0"
                          style={{ color: 'var(--tx-2)' }}
                        >
                          {p.count.toLocaleString('zh-CN')} ({p.percentage}%)
                        </span>
                      </button>
                      {isExpanded && (
                        <div
                          className="mt-1 mb-2 sm:ml-40 p-3.5 rounded-lg text-xs sm:text-sm leading-relaxed"
                          style={{
                            background: 'var(--bg-1)',
                            border: `1px solid ${cfg.softBorder}`,
                            color: 'var(--tx-1)',
                          }}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                              style={{
                                background: cfg.softBg,
                                border: `1px solid ${cfg.softBorder}`,
                                color: cfg.tokenColor,
                              }}
                            >
                              {cfg.badge} {cfg.label}
                            </span>
                            <span className="text-xs font-mono" style={{ color: 'var(--tx-3)' }}>
                              {p.count.toLocaleString('zh-CN')} / {data.totalCharts.toLocaleString('zh-CN')} 盘（{p.percentage}%）
                            </span>
                          </div>
                          <p style={{ color: 'var(--tx-2)' }}>{p.description}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredPatterns.length === 0 && (
                  <div className="text-center py-10 text-sm" style={{ color: 'var(--tx-3)' }}>
                    没有匹配的格局
                  </div>
                )}
              </div>
            </section>

            {/* Top 10 Detail Cards */}
            <section
              className="rounded-2xl p-5 sm:p-6"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
                boxShadow: 'var(--sh-xs)',
              }}
            >
              <h2 className="text-lg font-bold mb-5" style={{ color: 'var(--tx-0)' }}>
                TOP 10 高频格局详解
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.top10.map((p, i) => {
                  const cfg = LEVEL_CONFIG[p.level] || LEVEL_CONFIG.neutral;
                  return (
                    <div
                      key={p.name}
                      className="rounded-xl p-4"
                      style={{
                        background: 'var(--bg-1)',
                        border: '1px solid var(--bdr)',
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="text-xl font-bold font-mono shrink-0"
                          style={{ color: 'var(--tx-3)' }}
                        >
                          #{i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="font-bold text-sm sm:text-base" style={{ color: 'var(--tx-0)' }}>
                              {p.name}
                            </span>
                            <span
                              className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                              style={{
                                color: cfg.tokenColor,
                                background: cfg.softBg,
                                border: `1px solid ${cfg.softBorder}`,
                              }}
                            >
                              {cfg.badge} {cfg.label}
                            </span>
                          </div>
                          <div className="text-xs font-mono font-medium mb-1.5" style={{ color: 'var(--ac)' }}>
                            {p.count.toLocaleString('zh-CN')} 盘 · {p.percentage}%
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--tx-2)' }}>
                            {p.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>

      <footer
        className="py-6 text-center text-xs"
        style={{ borderTop: '1px solid var(--bdr)', color: 'var(--tx-3)' }}
      >
        <p>数据来源：六十甲子 51.8 万紫微斗数命盘 · 格局判定依据《紫微斗数全书》《骨髓赋》严格规则</p>
      </footer>
    </div>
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
      <div className="text-[11px] mt-0.5" style={{ color: 'var(--tx-3)' }}>
        {sub}
      </div>
    </div>
  );
}
