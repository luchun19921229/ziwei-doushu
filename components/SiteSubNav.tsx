'use client';
import Link from 'next/link';
import { useTheme } from './ThemeProvider';

export type SubNavRoute = 'heatmap' | 'similar' | 'patterns' | 'chart';

const NAV_ITEMS: Array<{ key: SubNavRoute | 'home' | 'heming'; href: string; label: string }> = [
  { key: 'home', href: '/', label: '首页' },
  { key: 'chart', href: '/chart', label: '排盘' },
  { key: 'heming', href: '/heming', label: '合盘' },
  { key: 'heatmap', href: '/heatmap', label: '热力图' },
  { key: 'similar', href: '/similar', label: '相似搜索' },
  { key: 'patterns', href: '/patterns', label: '格局统计' },
];

export default function SiteSubNav({ current }: { current: SubNavRoute }) {
  const { theme, toggle } = useTheme();

  return (
    <header
      className="sticky top-0 z-50 backdrop-blur-md no-print"
      style={{
        background: 'color-mix(in srgb, var(--bg-0) 90%, transparent)',
        borderBottom: '1px solid var(--bdr)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="text-base sm:text-lg font-bold tracking-wider shrink-0"
          style={{ color: 'var(--ac)', textDecoration: 'none' }}
        >
          紫微命盘
        </Link>

        <nav
          aria-label="主导航"
          className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto"
          style={{ scrollbarWidth: 'none' }}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.key === current;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className="px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm rounded-lg transition-colors shrink-0 whitespace-nowrap"
                style={{
                  textDecoration: 'none',
                  background: active ? 'var(--ac-bg)' : 'transparent',
                  border: active ? '1px solid var(--ac-bdr)' : '1px solid transparent',
                  color: active ? 'var(--ac)' : 'var(--tx-2)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggle}
            aria-label={theme === 'dark' ? '切换亮色主题' : '切换暗色主题'}
            className="ml-1 px-2.5 py-1 text-xs rounded-full transition-colors shrink-0 whitespace-nowrap"
            style={{
              border: '1px solid var(--ac-bdr)',
              background: 'var(--ac-bg)',
              color: 'var(--ac)',
              cursor: 'pointer',
            }}
          >
            {theme === 'dark' ? '☾ 暗色' : '☀ 亮色'}
          </button>
        </nav>
      </div>
    </header>
  );
}
