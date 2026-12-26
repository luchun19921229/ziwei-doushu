'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import FamousPersonCard from '../FamousPersonCard';
import { FAMOUS_PERSONS, FAMOUS_CATEGORIES } from '@/lib/ziwei/famous';
import type { FamousPerson } from '@/lib/ziwei/famous';

interface FamousChartsProps {
  colors: Record<string, string>;
  theme: 'light' | 'dark';
}

export default function FamousCharts({ colors, theme }: FamousChartsProps) {
  const [selectedCategory, setSelectedCategory] = useState<FamousPerson['category'] | 'all'>('all');
  const [visibleCount, setVisibleCount] = useState(6);

  const filteredPersons = selectedCategory === 'all'
    ? FAMOUS_PERSONS
    : FAMOUS_PERSONS.filter((p) => p.category === selectedCategory);

  const displayedPersons = filteredPersons.slice(0, visibleCount);
  const hasMore = filteredPersons.length > visibleCount;

  const categoryColors: Record<string, string> = {
    '商业': colors.goldSolid || '#d4a843',
    '文艺': '#c084fc',
    '科技': '#60a5fa',
    '体育': '#fb923c',
    '历史': '#facc15',
  };

  return (
    <section className="relative z-10 px-6 md:px-10 lg:px-14 py-20" style={{ background: 'transparent' }}>
      <div className="mx-auto" style={{ maxWidth: '1280px' }}>
        {/* 标题区域 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
          className="text-center mb-10"
        >
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="h-px w-12" style={{ background: colors.goldLine }} />
            <span className="text-[10px] tracking-[0.5em] uppercase" style={{ color: colors.tagText }}>
              Famous Charts
            </span>
            <div className="h-px w-12" style={{ background: colors.goldLine }} />
          </div>
          <h2
            className={`grad-text ${theme === 'dark' ? 'grad-text-dark' : 'grad-text-light'} font-bold mb-4 tracking-tight`}
            style={{ fontSize: 'clamp(28px, 3.5vw, 42px)' }}
          >
            名人命盘 · 经典案例
          </h2>
          <p className="text-sm leading-relaxed max-w-2xl mx-auto" style={{ color: colors.textSecond }}>
            从商业巨擘到文艺科技代表，{FAMOUS_PERSONS.length} 位公众人物的紫微命盘对照研究（点击可直接排盘推演）
          </p>
        </motion.div>

        {/* 分类筛选 */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          viewport={{ once: true }}
          className="flex flex-wrap justify-center gap-2 mb-10"
        >
          <motion.button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              setSelectedCategory('all');
              setVisibleCount(6);
            }}
            className="px-4 py-2 rounded-full text-[11px] font-medium transition-all"
            style={{
              background: selectedCategory === 'all'
                ? colors.goldSolid
                : (theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)'),
              color: selectedCategory === 'all' ? '#fff' : colors.textMuted,
              border: selectedCategory === 'all'
                ? '1px solid transparent'
                : `1px solid ${colors.goldLine}`,
              cursor: 'pointer',
            }}
          >
            全部 ({FAMOUS_PERSONS.length})
          </motion.button>
          {FAMOUS_CATEGORIES.map((cat) => {
            const count = FAMOUS_PERSONS.filter((p) => p.category === cat).length;
            const active = selectedCategory === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                aria-pressed={active}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(6);
                }}
                className="px-4 py-2 rounded-full text-[11px] font-medium transition-all"
                style={{
                  background: active
                    ? (categoryColors[cat] || colors.goldSolid)
                    : (theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)'),
                  color: active ? '#fff' : colors.textMuted,
                  border: active
                    ? '1px solid transparent'
                    : `1px solid ${colors.goldLine}`,
                  cursor: 'pointer',
                }}
              >
                {cat} ({count})
              </motion.button>
            );
          })}
        </motion.div>

        {/* 名人卡片网格 */}
        <AnimatePresence mode="popLayout">
          <motion.div
            key={selectedCategory}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {displayedPersons.map((person, index) => (
              <motion.div
                key={person.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: index * 0.04 }}
                className="flex flex-col"
              >
                <div className="flex-1">
                  <FamousPersonCard person={person} />
                </div>
                <div className="-mt-2 mb-2 flex justify-end px-1">
                  <Link
                    href={`/chart?famous=${encodeURIComponent(person.id)}`}
                    className="text-xs px-3 py-1 rounded-full transition-colors"
                    style={{
                      textDecoration: 'none',
                      color: colors.goldSolid,
                      border: `1px solid ${colors.goldLine}`,
                      background: theme === 'dark' ? 'rgba(212,168,67,0.08)' : 'rgba(184,146,42,0.08)',
                    }}
                  >
                    推演 {person.name} 的命盘 →
                  </Link>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>

        {/* 加载更多 */}
        {hasMore && (
          <div className="text-center mt-8">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setVisibleCount((prev) => prev + 6)}
              className="px-8 py-3 rounded-full text-xs sm:text-sm font-medium transition-all"
              style={{
                background: 'transparent',
                border: `1px solid ${colors.goldLine}`,
                color: colors.goldSolid,
                cursor: 'pointer',
              }}
            >
              加载更多 · 还有 {filteredPersons.length - visibleCount} 位案例
            </motion.button>
          </div>
        )}
      </div>
    </section>
  );
}
