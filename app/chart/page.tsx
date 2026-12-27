'use client';
import Glyph from '@/components/Glyph';
import { useState, useEffect } from 'react';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import PatternsCard from '@/components/PatternsCard';
import FamousPersonCard from '@/components/FamousPersonCard';
import ShareModal from '@/components/ShareModal';
import { FAMOUS_PERSONS } from '@/lib/ziwei/famous';
import type { BirthInfo, ZiweiChart, Star, Palace } from '@/lib/ziwei/types';
import type { TimeView } from '@/components/TimeNav';
import { formToSearchParams, searchParamsToForm, formToBirthInfo } from '@/lib/ziwei/share';
import { useHistory } from '@/lib/ziwei/history';

export default function ChartPage() {

  // ── 命盘状态 ──────────────────────────────────────────────
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedForm, setSavedForm] = useState<BirthFormState | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // ── 聚焦状态（宫位/星曜/四化）────────────────────────────
  const [focus, setFocus] = useState<{ type: 'star' | 'palace' | 'sihua'; label: string; star?: Star; palace?: Palace; siHua?: string; view?: TimeView } | null>(null);

  const { history, save: saveHistory, remove: removeHistory } = useHistory();

  // ── URL 参数自动起盘 ──────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const formData = searchParamsToForm(params);
    if (!formData?.year) return;
    const fullForm: BirthFormState = {
      name: '', year: '', month: '', day: '',
      clockHour: '8', clockMinute: '0', unknownTime: false,
      province: '', city: '', longitude: 120, gender: 'male',
      ...formData,
    };
    setSavedForm(fullForm);
    handleSubmit(formToBirthInfo(fullForm));
  }, []);

  // ── 起盘 ──────────────────────────────────────────────────
  const handleSubmit = async (info: BirthInfo) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.palaces) || data.palaces.length !== 12) {
        setError(res.status === 400 ? '请检查出生日期、时辰和性别' : '命盘生成失败，请稍后重试');
        return;
      }
      setChart(data);
      setFocus(null);
    } catch {
      setError('连接失败，请检查网络后重试');
    } finally {
      setLoading(false);
    }
  };

  // ── 重置 ──────────────────────────────────────────────────
  const handleReset = () => {
    setChart(null);
    setError('');
    setFocus(null);
    setSavedForm(null);
    setFormKey(k => k + 1);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/chart');
    }
  };

  const handleLoadHistory = (form: BirthFormState) => {
    setSavedForm(form);
    const params = formToSearchParams(form);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/chart?${params.toString()}`);
    }
    handleSubmit(formToBirthInfo(form));
  };

  // ── 命盘交互回调 ──────────────────────────────────────────
  const handleStarClick = (star: Star, palace: Palace) => {
    setFocus({ type: 'star', label: `${star.name} · ${palace.name}`, star, palace });
  };

  const handlePalaceClick = (palace: Palace) => {
    setFocus({ type: 'palace', label: palace.name, palace });
  };

  const handleSiHuaBadgeClick = (starName: string, siHua: string, view: TimeView) => {
    setFocus({ type: 'sihua', label: `${starName} 化${siHua}`, siHua, view });
  };

  // ─────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-0)' }}>
      {!chart ? (

        /* ═══════════════════════════════════════════════════
           表单视图
        ═══════════════════════════════════════════════════ */
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

          {/* 表单内容 */}
          <div style={{ maxWidth: '520px', margin: '0 auto', padding: '32px 14px 80px', flex: 1, width: '100%' }}>
            <div style={{ textAlign: 'center', marginBottom: '32px' }}>

              <h1 style={{ fontSize: '20px', fontWeight: 600, letterSpacing: '0.2em', color: 'var(--tx-0)', marginBottom: '8px' }}>
                我的星盘
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--tx-3)', letterSpacing: '0.05em' }}>
                输入出生年月日时 · 以公历为准
              </p>
            </div>

            <BirthForm
              key={formKey}
              onSubmit={handleSubmit}
              loading={loading}
              initialData={savedForm ?? undefined}
              onFormSave={form => {
                setSavedForm(form);
                if (form.year && form.month && form.day) {
                  saveHistory(form);
                  const params = formToSearchParams(form);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', `/chart?${params.toString()}`);
                  }
                }
              }}
            />

            {error && (
              <div style={{
                marginTop: '12px', padding: '12px 16px',
                background: 'rgba(168,50,40,0.06)',
                border: '1px solid rgba(168,50,40,0.2)',
                borderRadius: 'var(--r-md)',
                fontSize: '12px', color: 'var(--ji)',
                textAlign: 'center',
              }}>
                {error}
              </div>
            )}

            {/* 历史命盘 */}
            {history.length > 0 && (
              <div style={{ marginTop: '40px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <span style={{ fontSize: '10px', letterSpacing: '0.4em', color: 'var(--tx-3)' }}>历史星盘</span>
                  <div style={{ flex: 1, height: '1px', background: 'var(--bdr)' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {history.map(entry => (
                    <div
                      className="sticker"
                      key={entry.id}
                      tabIndex={0}
                      onKeyDown={e => {
                        if (e.target === e.currentTarget && e.key === 'Enter') handleLoadHistory(entry.form);
                      }}
                      onClick={() => handleLoadHistory(entry.form)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '10px 14px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--bdr)',
                        borderRadius: 'var(--r-md)',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s',
                      }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--ac-bdr)'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--bdr)'; }}
                    >
                      <span style={{ fontSize: '11px', color: 'var(--ac)', opacity: 0.5, flexShrink: 0 }}><Glyph name="spark"/></span>
                      <span style={{
                        fontSize: '12px', flex: 1,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: 'var(--tx-2)',
                      }}>
                        {entry.label}
                      </span>
                      <button
                        aria-label="删除记录" onClick={e => { e.stopPropagation(); removeHistory(entry.id); }}
                        style={{
                          fontSize: '16px', color: 'var(--tx-3)',
                          background: 'none', border: 'none',
                          cursor: 'pointer', lineHeight: 1, opacity: 0.5,
                          flexShrink: 0,
                        }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.opacity = '1'; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.opacity = '0.5'; }}
                      >
                        <Glyph name="close"/>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

      ) : (

        /* ═══════════════════════════════════════════════════
           命盘视图 — 桌面双栏 / 手机单栏
        ═══════════════════════════════════════════════════ */
        <div className="chart-page-root">

          {/* 左栏：命盘主舞台（含时间导航） */}
          <div className="chart-workspace-left">
            <ChartBoard
              chart={chart}
              onReset={handleReset}
              onShare={savedForm ? () => setShareModalOpen(true) : undefined}
              onStarSelect={handleStarClick}
              onPalaceSelect={handlePalaceClick}
              onSiHuaClick={handleSiHuaBadgeClick}
            />

          </div>

          {/* 右栏：洞察工作区 */}
          <div className="chart-workspace-right">
            {(() => {
              const famous = chart?.birthInfo ? FAMOUS_PERSONS.find(p =>
                p.name === chart.birthInfo!.name &&
                p.year === chart.birthInfo!.year &&
                p.month === chart.birthInfo!.month &&
                p.day === chart.birthInfo!.day,
              ) : undefined;
              return famous ? <FamousPersonCard person={famous} /> : null;
            })()}
            <InsightPanel
              chart={chart}
              selectedPalace={focus?.type === 'palace' ? focus.palace : undefined}
              selectedSiHua={focus?.type === 'sihua' ? { starName: focus.label.split(' ')[0].replace('化', ''), siHua: focus.siHua!, view: focus.view || 'mingpan' } : undefined}
            />
            <PatternsCard chart={chart} />
          </div>

        </div>
      )}

      {/* 分享弹窗（含卡片图 + 下载 + 复制链接）*/}
      {savedForm && (
        <ShareModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          chart={chart}
        />
      )}
    </div>
  );
}
