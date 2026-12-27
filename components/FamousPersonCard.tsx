'use client';
import Glyph from '@/components/Glyph';
import { motion } from 'framer-motion';
import type { FamousPerson } from '@/lib/ziwei/famous';

const CATEGORY_COLORS: Record<string, string> = {
  '商业': 'var(--lu)',
  '文艺': 'var(--quan)',
  '科技': 'var(--ke)',
  '体育': 'var(--ac)',
  '历史': 'var(--ac)',
};

export default function FamousPersonCard({ person }: { person: FamousPerson }) {
  const catColor = CATEGORY_COLORS[person.category] ?? 'var(--ac)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="card-glass rounded-xl p-4 mb-4"
      style={{
        border: `1px solid var(--bdr)`,
        background: `linear-gradient(135deg, var(--bg-1), transparent 60%)`,
      }}
    >
      <div className="text-[10px] tracking-widest mb-3 flex items-center gap-2" style={{ color: 'var(--tx-2)' }}>
        <span style={{ color: catColor, opacity: 0.9, fontSize: '12px' }}><Glyph name="spark"/></span>
        名人命盘
        <span className="text-[9px] px-2 py-0.5 rounded-full ml-auto"
          style={{ color: catColor, background: 'var(--wash)', border: `1px solid var(--bdr)` }}>
          {person.category}
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-baseline gap-3 flex-wrap">
          <span className="text-base font-semibold" style={{ color: 'var(--tx-1)', letterSpacing: '0.02em' }}>
            {person.name}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--tx-2)' }}>
            {person.year}年 · {person.gender === 'male' ? '男命' : '女命'}
          </span>
        </div>

        <div className="text-[11px]" style={{ color: 'var(--tx-2)', opacity: 0.85 }}>
          {person.description}
        </div>

        <div className="text-[11px] leading-relaxed px-3 py-2.5 rounded-md"
          style={{
            color: 'var(--tx-2)',
            background: 'var(--bg-1)',
            border: `1px solid var(--bdr)`,
          }}>
          <span style={{ color: catColor, fontWeight: 600, marginRight: '4px' }}>命盘亮点：</span>
          {person.notable}
        </div>

        <div className="text-[10px] mt-2" style={{ color: 'var(--tx-2)', lineHeight: 1.5 }}>
           出生时辰为公开文献估算值，仅供研究参考。下方 AI 解读基于此命盘自动生成，与本人无关。
        </div>
      </div>
    </motion.div>
  );
}
