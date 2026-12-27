'use client';
import Glyph from '@/components/Glyph';
import { motion } from 'framer-motion';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { detectPatterns } from '@/lib/ziwei/patterns';

const LevelStyle = {
  excellent: { dot: 'bg-quan', label: 'text-quan', badge: 'badge-quan' },
  good: { dot: 'bg-lu', label: 'text-lu', badge: 'badge-lu' },
  neutral: { dot: 'bg-ke', label: 'text-ke', badge: 'badge-ke' },
  caution: { dot: 'bg-ji', label: 'text-ji', badge: 'badge-ji' },
};

export default function PatternsCard({ chart }: { chart: ZiweiChart }) {
  const patterns = detectPatterns(chart);
  if (patterns.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="card-glass p-4"
    >
      <div className="text-xs tracking-widest mb-3 flex items-center gap-2" style={{ color: 'var(--tx-2)' }}>
        <span style={{ color: 'var(--ac)' }}><Glyph name="spark"/></span>
        格局识别（严格古书条件）
        <span className="text-xs ml-auto" style={{ color: 'var(--tx-2)' }}>{patterns.length}个</span>
      </div>
      <div className="space-y-2">
        {patterns.map((p, i) => {
          const st = LevelStyle[p.level];
          return (
            <motion.div
              key={`${p.name}-${i}`}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="card-inner rounded-lg p-3"
            >
              <div className="flex items-center gap-2 mb-1.5">
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${st.dot}`} />
                <span className={`text-xs font-medium ${st.label}`}>{p.name}</span>
                <div className="flex gap-1 ml-auto">
                  {p.palaces.slice(0, 2).map(pa => (
                    <span key={pa} className={`text-xs px-1.5 py-px rounded-full border ${st.badge}`}>
                      {pa.replace('宫', '')}
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-xs leading-relaxed pl-3.5" style={{ color: 'var(--tx-2)' }}>
                {p.description}
              </p>

              {p.conditions && (
                <div className="mt-2 pl-3.5 space-y-0.5">
                  {p.conditions.required.length > 0 && (
                    <div className="text-xs leading-relaxed" style={{ color: 'var(--tx-2)' }}>
                      <span className="font-medium" style={{ color: 'var(--ac)' }}>必须</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.required.join('、')}
                    </div>
                  )}
                  {p.conditions.bonus && p.conditions.bonus.length > 0 && (
                    <div className="text-xs leading-relaxed" style={{ color: 'var(--tx-2)' }}>
                      <span className="font-medium text-lu">加分</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.bonus.join('、')}
                    </div>
                  )}
                  {p.conditions.breaking && p.conditions.breaking.length > 0 && (
                    <div className="text-xs leading-relaxed" style={{ color: 'var(--tx-2)' }}>
                      <span className="font-medium text-tx-2">破格</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.breaking.join('、')}
                    </div>
                  )}
                </div>
              )}

              {p.source && (
                <div className="text-xs mt-1.5 pl-3.5" style={{ color: 'var(--tx-2)' }}>
                  出处 · {p.source}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
