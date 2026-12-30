'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Glyph from './Glyph';

const routes = [
  ['/', '首页', 'home'], ['/chart', '星盘速排', 'chart'], ['/heming', '双人合盘', 'pair'],
  ['/patterns','格局统计','grid'], ['/similar', '同频寻人', 'search'], ['/knowledge', '星曜图鉴', 'book'], ['/heatmap', '格局热力', 'grid'],
] as const;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [theme, setTheme] = useState('pink');
  useEffect(() => setTheme(document.documentElement.dataset.theme || 'pink'), []);
  function choose(value: string) {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem('ziwei-theme', value); } catch { /* 仍可在本页切换 */ }
  }
  return <>
    <header className="dock no-print">
      <Link href="/" className="brand"><Glyph name="spark" size={25}/>紫微星图</Link>
      <nav aria-label="主导航">
        {routes.map(([url,label,icon]) => <Link key={url} href={url} aria-current={(path === url || path.startsWith(url + '/')) ? 'page' : undefined}><Glyph name={icon}/>{label}</Link>)}
      </nav>
      <div className="switcher">
        {['pink','lavender'].map((value,i) => <button key={value} aria-pressed={theme === value} onClick={() => choose(value)}>{i ? '星云紫' : '樱雾粉'}</button>)}
      </div>
    </header>
    {children}
  </>;
}
