'use client';

import { useState, useEffect, useMemo } from 'react';
import SiteSubNav from '@/components/SiteSubNav';
import { useTheme } from '@/components/ThemeProvider';

interface HeatmapData {
  totalCharts: number;
  generatedAt: string;
  stars: string[];
  palaces: string[];
  palaceNames?: string[];
  starPalace: Record<string, Record<string, number>>;
  starTotal: Record<string, number>;
  palaceTotal: Record<string, number>;
}

function getCellColors(value: number, max: number, isDark: boolean): { bg: string; fg: string } {
  if (max === 0 || value === 0) {
    return isDark
      ? { bg: 'rgba(255, 255, 255, 0.03)', fg: 'var(--tx-3)' }
      : { bg: 'rgba(0, 0, 0, 0.025)', fg: 'var(--tx-3)' };
  }
  const t = Math.min(Math.max(value / max, 0), 1);
  if (isDark) {
    const h = Math.round(215 - t * 172); // 深蓝 → 暖金
    const s = Math.round(36 + t * 44);
    const l = Math.round(14 + t * 36);
    return {
      bg: `hsl(${h} ${s}% ${l}%)`,
      fg: t > 0.45 ? '#0d0d0b' : '#e8eef6',
    };
  }
  const h = Math.round(44 - t * 10); // 暖米金 → 墨琥珀
  const s = Math.round(45 + t * 35);
  const l = Math.round(94 - t * 48);
  return {
    bg: `hsl(${h} ${s}% ${l}%)`,
    fg: t > 0.52 ? '#ffffff' : '#1a1a18',
  };
}

function formatNumber(n: number): string {
  return n.toLocaleString('zh-CN');
}

export default function HeatmapPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [data, setData] = useState<HeatmapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCell, setActiveCell] = useState<{ star: string; palace: string; count: number } | null>(null);

  useEffect(() => {
    fetch('/data/star-heatmap.json')
      .then((r) => {
        if (!r.ok) throw new Error('数据文件未找到');
        return r.json();
      })
      .then((d: HeatmapData) => {
        setData(d);
        setLoading(false);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : '加载失败');
        setLoading(false);
      });
  }, []);

  const globalMax = useMemo(() => {
    if (!data) return 0;
    let max = 0;
    for (const star of data.stars) {
      for (const branch of data.palaces) {
        const v = data.starPalace[star]?.[branch] || 0;
        if (v > max) max = v;
      }
    }
    return max;
  }, [data]);

  const topCombos = useMemo(() => {
    if (!data) return [];
    const combos: Array<{ star: string; palace: string; count: number }> = [];
    for (const star of data.stars) {
      for (const branch of data.palaces) {
        const count = data.starPalace[star]?.[branch] || 0;
        if (count > 0) combos.push({ star, palace: branch, count });
      }
    }
    combos.sort((a, b) => b.count - a.count);
    return combos.slice(0, 10);
  }, [data]);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}
    >
      <SiteSubNav current="heatmap" />

      <main className="flex-1 pt-10 pb-16 px-4 max-w-7xl w-full mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1
            className={`grad-text ${isDark ? 'grad-text-dark' : 'grad-text-light'} text-3xl sm:text-4xl font-bold mb-2`}
          >
            星曜分布热力图
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--tx-2)' }}>
            六十甲子全量命盘样本的十四主星 × 十二地支落宫频率矩阵
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20" role="status">
            <div
              className="w-10 h-10 border-4 rounded-full animate-spin mb-4"
              style={{ borderColor: 'var(--ac-bdr)', borderTopColor: 'var(--ac)' }}
            />
            <p className="text-sm" style={{ color: 'var(--tx-2)' }}>正在加载热力图数据...</p>
          </div>
        )}

        {/* Error */}
        {error && (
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
              {error}
            </p>
            <p className="text-xs" style={{ color: 'var(--tx-2)' }}>
              可运行 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-2)' }}>npx tsx scripts/build-star-heatmap.ts</code> 生成数据
            </p>
          </div>
        )}

        {data && (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-8 max-w-2xl mx-auto">
              <StatCard label="总命盘数" value={formatNumber(data.totalCharts)} />
              <StatCard label="主星数量" value={`${data.stars.length}`} />
              <StatCard label="地支宫位" value={`${data.palaces.length}`} />
            </div>

            {/* Active / Hovered Cell Readout Bar (accessible for touch, keyboard, and mouse) */}
            <div
              aria-live="polite"
              className="mb-3 px-4 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
              }}
            >
              {activeCell ? (
                <>
                  <div>
                    <span className="font-semibold" style={{ color: 'var(--ac)' }}>
                      {activeCell.star} · {activeCell.palace}宫
                    </span>
                  </div>
                  <div className="font-mono" style={{ color: 'var(--tx-1)' }}>
                    {formatNumber(activeCell.count)} 盘（
                    {data.totalCharts > 0 ? ((activeCell.count / data.totalCharts) * 100).toFixed(2) : '0.00'}
                    %）
                  </div>
                </>
              ) : (
                <span style={{ color: 'var(--tx-3)' }}>
                  提示：悬停、点击或用键盘聚焦任意单元格，可查看该主星对应地支宫位的精确盘数与占比
                </span>
              )}
            </div>

            {/* Responsive Accessible Table Wrapper */}
            <p className="mb-2 text-xs sm:hidden" style={{ color: 'var(--tx-3)' }}>
              左右滑动查看完整热力图 →
            </p>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="heatmap-table-caption"
              className="w-full max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-xl p-3 sm:p-4"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--bdr)',
                boxShadow: 'var(--sh-xs)',
              }}
            >
              <table
                className="w-full"
                style={{
                  minWidth: '760px',
                  borderCollapse: 'separate',
                  borderSpacing: '2px',
                }}
              >
                <caption
                  id="heatmap-table-caption"
                  className="text-left text-xs pb-2"
                  style={{ color: 'var(--tx-3)' }}
                >
                  十四主星在十二地支宫位的落宫占比（单位：%，行末与列底为总盘数）
                </caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="text-left text-xs font-semibold p-2 w-20"
                      style={{
                        position: 'sticky',
                        insetInlineStart: 0,
                        zIndex: 2,
                        background: 'var(--bg-card)',
                        color: 'var(--tx-2)',
                      }}
                    >
                      星曜 \ 地支
                    </th>
                    {data.palaces.map((branch) => (
                      <th key={branch} scope="col" className="text-center p-2">
                        <div className="text-xs font-semibold" style={{ color: 'var(--tx-0)' }}>
                          {branch}宫
                        </div>
                      </th>
                    ))}
                    <th
                      scope="col"
                      className="text-center text-xs font-semibold p-2 w-24"
                      style={{ color: 'var(--tx-2)' }}
                    >
                      合计
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.stars.map((star) => (
                    <tr key={star}>
                      <th
                        scope="row"
                        className="text-left text-sm font-semibold p-2 whitespace-nowrap"
                        style={{
                          position: 'sticky',
                          insetInlineStart: 0,
                          zIndex: 1,
                          background: 'var(--bg-card)',
                          color: 'var(--tx-0)',
                        }}
                      >
                        {star}
                      </th>
                      {data.palaces.map((branch) => {
                        const count = data.starPalace[star]?.[branch] || 0;
                        const pct = data.totalCharts > 0 ? (count / data.totalCharts) * 100 : 0;
                        const { bg, fg } = getCellColors(count, globalMax, isDark);
                        const isSelected = activeCell?.star === star && activeCell?.palace === branch;
                        return (
                          <td
                            key={branch}
                            tabIndex={0}
                            onMouseEnter={() => setActiveCell({ star, palace: branch, count })}
                            onFocus={() => setActiveCell({ star, palace: branch, count })}
                            onClick={() => setActiveCell({ star, palace: branch, count })}
                            aria-label={`${star}在${branch}宫：${formatNumber(count)}盘，占${pct.toFixed(2)}%`}
                            className="text-center p-1.5 rounded transition-transform cursor-pointer focus:outline-none"
                            style={{
                              backgroundColor: bg,
                              color: fg,
                              outline: isSelected ? '2px solid var(--ac)' : 'none',
                              outlineOffset: '-1px',
                            }}
                          >
                            <span className="text-[11px] font-mono font-medium">
                              {count > 0 ? (pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)) : '—'}
                            </span>
                          </td>
                        );
                      })}
                      <td
                        className="text-center text-xs font-mono p-1.5"
                        style={{ color: 'var(--tx-2)' }}
                      >
                        {formatNumber(data.starTotal[star] || 0)}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <th
                      scope="row"
                      className="text-left text-xs font-semibold p-2"
                      style={{
                        position: 'sticky',
                        insetInlineStart: 0,
                        zIndex: 1,
                        background: 'var(--bg-card)',
                        color: 'var(--tx-2)',
                        borderTop: '1px solid var(--bdr)',
                      }}
                    >
                      宫位合计
                    </th>
                    {data.palaces.map((branch) => (
                      <td
                        key={branch}
                        className="text-center text-xs font-mono p-1.5"
                        style={{ color: 'var(--tx-2)', borderTop: '1px solid var(--bdr)' }}
                      >
                        {formatNumber(data.palaceTotal[branch] || 0)}
                      </td>
                    ))}
                    <td
                      className="text-center text-xs font-mono p-1.5"
                      style={{ color: 'var(--tx-3)', borderTop: '1px solid var(--bdr)' }}
                    >
                      {formatNumber(data.totalCharts * data.stars.length)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Color Legend */}
            <div
              className="flex items-center justify-center gap-3 mt-6 text-xs"
              style={{ color: 'var(--tx-3)' }}
            >
              <span>低频 (0%)</span>
              <div
                className="flex h-3.5 rounded overflow-hidden"
                style={{ border: '1px solid var(--bdr)' }}
                aria-hidden="true"
              >
                {Array.from({ length: 20 }, (_, i) => {
                  const t = i / 19;
                  const { bg } = getCellColors(t * globalMax, globalMax, isDark);
                  return <div key={i} className="w-4 sm:w-5 h-full" style={{ backgroundColor: bg }} />;
                })}
              </div>
              <span>
                高频 ({data.totalCharts > 0 ? ((globalMax / data.totalCharts) * 100).toFixed(1) : 0}%)
              </span>
            </div>

            {/* Top 10 Star-Branch Combinations */}
            <section className="mt-10" aria-labelledby="top-combos-heading">
              <h2
                id="top-combos-heading"
                className="text-lg font-bold mb-4"
                style={{ color: 'var(--tx-0)' }}
              >
                高频主星落宫 TOP 10
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {topCombos.map((c, i) => (
                  <div
                    key={`${c.star}-${c.palace}`}
                    className="rounded-xl p-3.5"
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--bdr)',
                      boxShadow: 'var(--sh-xs)',
                    }}
                  >
                    <div className="text-xs font-mono mb-1" style={{ color: 'var(--tx-3)' }}>
                      #{i + 1}
                    </div>
                    <div className="text-sm font-semibold" style={{ color: 'var(--ac)' }}>
                      {c.star} × {c.palace}宫
                    </div>
                    <div className="text-lg font-bold mt-0.5" style={{ color: 'var(--tx-0)' }}>
                      {formatNumber(c.count)}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--tx-3)' }}>
                      占 {((c.count / data.totalCharts) * 100).toFixed(2)}% 命盘
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <div className="mt-10 text-center text-xs" style={{ color: 'var(--tx-3)' }}>
              数据生成时间：{new Date(data.generatedAt).toLocaleString('zh-CN')}
            </div>
          </>
        )}
      </main>

      <footer
        className="py-6 text-center text-xs"
        style={{ borderTop: '1px solid var(--bdr)', color: 'var(--tx-3)' }}
      >
        <p>紫微斗数开源排盘引擎 · 六十甲子主星落宫频率统计</p>
      </footer>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-xl p-4 text-center"
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--bdr)',
        boxShadow: 'var(--sh-xs)',
      }}
    >
      <div className="text-2xl font-bold" style={{ color: 'var(--ac)' }}>
        {value}
      </div>
      <div className="text-xs mt-1" style={{ color: 'var(--tx-2)' }}>
        {label}
      </div>
    </div>
  );
}
