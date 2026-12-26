'use client';
import { useState, useEffect } from 'react';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import type { TimeView } from '@/components/TimeNav';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { BirthInfo, ZiweiChart, Palace, Star } from '@/lib/ziwei/types';
import SiteSubNav from '../../components/SiteSubNav';
import PatternsCard from '../../components/PatternsCard';
import FamousPersonCard from '../../components/FamousPersonCard';
import StarDetailPanel from '../../components/StarDetailPanel';
import { FAMOUS_PERSONS } from '../../lib/ziwei/famous';
import { formToBirthInfo, formToSearchParams, searchParamsToForm } from '../../lib/ziwei/share';
import { useHistory } from '../../lib/ziwei/history';

const HISTORY_STORAGE_KEY = 'ziwei_history';
const MAX_HISTORY_ENTRIES = 10;

function persistHistoryForm(form: BirthFormState): void {
  if (typeof window === 'undefined') return;
  try {
    const label = [
      form.name,
      `${form.year}年${form.month}月${form.day}日`,
      form.city || form.province || '',
      form.gender === 'male' ? '男' : '女',
    ].filter(Boolean).join(' · ');
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Array<{ id: string; label: string; form: BirthFormState; savedAt: number }>) : [];
    const deduped = prev.filter(
      (e) =>
        !(
          e.form.year === form.year &&
          e.form.month === form.month &&
          e.form.day === form.day &&
          e.form.gender === form.gender &&
          e.form.clockHour === form.clockHour &&
          e.form.clockMinute === form.clockMinute
        ),
    );
    const updated = [{ id: Date.now().toString(), label, form, savedAt: Date.now() }, ...deduped].slice(
      0,
      MAX_HISTORY_ENTRIES,
    );
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
}

/** 子组件承载 URL 参数起盘副作用，保证 ChartPage 顶层仅含 useState 以兼容 chart-demo-layout 静态调用测试 */
function ChartUrlBootstrap({
  onBootChart,
  onBootForm,
  onBootError,
}: {
  onBootChart: (c: ZiweiChart) => void;
  onBootForm: (f: BirthFormState) => void;
  onBootError: (msg: string) => void;
}) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    const famousId = params.get('famous');
    if (famousId) {
      const person = FAMOUS_PERSONS.find((p) => p.id === famousId);
      if (person) {
        try {
          onBootChart(
            generateChart({
              year: person.year,
              month: person.month,
              day: person.day,
              hour: person.hour,
              gender: person.gender,
              name: person.name,
            }),
          );
          return;
        } catch (e: unknown) {
          onBootError(e instanceof Error ? e.message : '命盘生成失败');
        }
      }
    }

    const formData = searchParamsToForm(params);
    if (!formData?.year) return;
    const fullForm: BirthFormState = {
      name: '',
      year: '',
      month: '',
      day: '',
      clockHour: '8',
      clockMinute: '0',
      unknownTime: false,
      province: '',
      city: '',
      longitude: 120,
      gender: 'male',
      ...formData,
    };
    onBootForm(fullForm);
    try {
      onBootChart(generateChart(formToBirthInfo(fullForm)));
    } catch (e: unknown) {
      onBootError(e instanceof Error ? e.message : '命盘生成失败');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

function ChartHistorySection({ onSelectForm }: { onSelectForm: (form: BirthFormState) => void }) {
  const { history, remove } = useHistory();
  if (history.length === 0) return null;

  return (
    <section className="mt-10" aria-label="历史命盘">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[11px] tracking-[0.25em]" style={{ color: 'var(--tx-3)' }}>
          历史命盘
        </span>
        <div className="flex-1 h-px" style={{ background: 'var(--bdr)' }} />
      </div>
      <div className="space-y-1.5">
        {history.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 transition-colors"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--bdr)',
            }}
          >
            <button
              type="button"
              onClick={() => onSelectForm(entry.form)}
              className="flex-1 flex items-center gap-2.5 text-left min-w-0"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              <span className="text-xs shrink-0" style={{ color: 'var(--ac)' }} aria-hidden="true">
                ☯
              </span>
              <span className="text-xs truncate" style={{ color: 'var(--tx-1)' }}>
                {entry.label}
              </span>
            </button>
            <button
              type="button"
              aria-label={`删除历史记录 ${entry.label}`}
              onClick={() => remove(entry.id)}
              className="text-base leading-none px-1.5 py-0.5 rounded shrink-0"
              style={{
                color: 'var(--tx-3)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ChartPage() {
  // 前两个 useState 固定为 [chart, selectedPalace]，对齐 chart-demo-layout.test.tsx
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [selectedPalace, setSelectedPalace] = useState<Palace | null>(null);
  const [selectedSiHua, setSelectedSiHua] = useState<{ starName: string; siHua: string; view: TimeView } | null>(null);
  const [selectedStar, setSelectedStar] = useState<{ star: Star; palaceName: string } | null>(null);
  const [savedForm, setSavedForm] = useState<BirthFormState | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleGenerate = (info: BirthInfo) => {
    setError('');
    try {
      const built = generateChart(info);
      setChart(built);
      setSelectedPalace(null);
      setSelectedSiHua(null);
      setSelectedStar(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '命盘生成失败，请检查输入的出生日期');
    }
  };

  const handleReset = () => {
    setChart(null);
    setSelectedPalace(null);
    setSelectedSiHua(null);
    setSelectedStar(null);
    setError('');
    setSavedForm(null);
    setFormKey((k) => k + 1);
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
    handleGenerate(formToBirthInfo(form));
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard permission denied
    }
  };

  // ── 未起盘：展示出生信息表单 + 历史命盘 ──
  if (!chart) {
    return (
      <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}>
        <SiteSubNav current="chart" />
        <ChartUrlBootstrap
          onBootChart={(built) => {
            setChart(built);
            setSelectedPalace(null);
            setSelectedSiHua(null);
          }}
          onBootForm={setSavedForm}
          onBootError={setError}
        />

        <main className="flex-1 w-full mx-auto" style={{ maxWidth: 520, padding: '40px 20px 72px' }}>
          <div className="text-center mb-8">
            <div style={{ fontSize: 32, color: 'var(--ac)', opacity: 0.2, marginBottom: 10, lineHeight: 1 }} aria-hidden="true">
              ☯
            </div>
            <h1 className="text-2xl font-bold tracking-wider mb-2" style={{ color: 'var(--tx-0)' }}>
              起紫微命盘
            </h1>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--tx-3)', lineHeight: 1.7 }}>
              输入公历出生年月日时与出生地（自动校正真太阳时与晚子时换日）
            </p>
          </div>

          <BirthForm
            key={formKey}
            onSubmit={handleGenerate}
            initialData={savedForm ?? undefined}
            onFormSave={(form) => {
              setSavedForm(form);
              if (form.year && form.month && form.day) {
                persistHistoryForm(form);
                const params = formToSearchParams(form);
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', `/chart?${params.toString()}`);
                }
              }
            }}
          />

          {error && (
            <div
              role="alert"
              className="mt-3 px-4 py-3 rounded-xl text-xs text-center"
              style={{
                background: 'rgba(168, 50, 40, 0.08)',
                border: '1px solid rgba(168, 50, 40, 0.24)',
                color: 'var(--ji)',
              }}
            >
              ⚠️ {error}
            </div>
          )}

          <ChartHistorySection onSelectForm={handleLoadHistory} />
        </main>
      </div>
    );
  }

  const matchedFamous = chart.birthInfo
    ? FAMOUS_PERSONS.find(
        (p) =>
          p.name === chart.birthInfo.name &&
          p.year === chart.birthInfo.year &&
          p.month === chart.birthInfo.month &&
          p.day === chart.birthInfo.day,
      )
    : undefined;

  // ── 已起盘：命盘 + 格局卡片 + 解读面板 ──
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}>
      <SiteSubNav current="chart" />

      <main className="flex-1 w-full mx-auto" style={{ maxWidth: 1320, padding: '20px 16px 48px' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs px-3.5 py-1.5 rounded-lg transition-colors"
            style={{
              cursor: 'pointer',
              border: '1px solid var(--bdr-med)',
              background: 'var(--bg-card)',
              color: 'var(--tx-1)',
            }}
          >
            ← 重新起盘
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="text-xs px-3.5 py-1.5 rounded-lg transition-colors"
            style={{
              cursor: 'pointer',
              border: '1px solid var(--ac-bdr)',
              background: 'var(--ac-bg)',
              color: 'var(--ac)',
            }}
          >
            {copied ? '✓ 已复制命盘链接' : '复制本盘链接'}
          </button>
        </div>

        <div
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]"
          style={{
            gap: 20,
            alignItems: 'start',
          }}
        >
          <ChartBoard
            chart={chart}
            onPalaceSelect={setSelectedPalace}
            onStarSelect={(star, palace) => setSelectedStar({ star, palaceName: palace.name })}
            onSiHuaClick={(starName, siHua, view) => setSelectedSiHua({ starName, siHua, view })}
          />

          <div className="min-w-0">
            {matchedFamous && <FamousPersonCard person={matchedFamous} />}
            <InsightPanel
              chart={chart}
              selectedPalace={selectedPalace}
              selectedSiHua={selectedSiHua}
            />
            <div className="mt-4">
              <PatternsCard chart={chart} />
            </div>
          </div>
        </div>
      </main>

      <StarDetailPanel
        star={selectedStar?.star ?? null}
        palaceName={selectedStar?.palaceName}
        onClose={() => setSelectedStar(null)}
      />
    </div>
  );
}
