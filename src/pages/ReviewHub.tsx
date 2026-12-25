import { useEffect, useState } from 'react';
import { NotebookPen, History as HistoryIcon } from 'lucide-react';
import type { NavigateFn } from '../types';
import { PageHeader } from '../components/ui';
import Mistakes from './Mistakes';
import HistoryPage from './History';

function ReviewHub({
  active,
  onNavigate,
  onFocusChange,
  speakOpts,
  intent,
}: {
  active?: boolean;
  onNavigate: NavigateFn;
  onFocusChange: (open: boolean) => void;
  speakOpts: { rate: number; voiceName: string };
  intent?: { tab: 'mistakes' | 'history'; nonce: number } | null;
}) {
  const [tab, setTab] = useState<'mistakes' | 'history'>('mistakes');
  const [historyDetailOpen, setHistoryDetailOpen] = useState(false);

  useEffect(() => {
    if (!intent) return;
    setTab(intent.tab);
    setHistoryDetailOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.nonce]);

  useEffect(() => {
    if (tab !== 'history') {
      setHistoryDetailOpen(false);
      onFocusChange(false);
    }
  }, [tab, onFocusChange]);

  useEffect(() => {
    onFocusChange(historyDetailOpen);
  }, [historyDetailOpen, onFocusChange]);

  useEffect(() => {
    if (!active) {
      setHistoryDetailOpen(false);
    }
  }, [active]);

  return (
    <div className="page review-hub">
      {!historyDetailOpen && (
        <>
          <PageHeader title="复盘" />
          <div className="review-tabs" role="tablist" aria-label="复盘内容">
            <button
              className={`review-tab ${tab === 'mistakes' ? 'active' : ''}`}
              role="tab"
              aria-selected={tab === 'mistakes'}
              onClick={() => setTab('mistakes')}
            >
              <NotebookPen size={17} strokeWidth={1.8} aria-hidden="true" />
              错题本
            </button>
            <button
              className={`review-tab ${tab === 'history' ? 'active' : ''}`}
              role="tab"
              aria-selected={tab === 'history'}
              onClick={() => setTab('history')}
            >
              <HistoryIcon size={17} strokeWidth={1.8} aria-hidden="true" />
              历史记录
            </button>
          </div>
        </>
      )}

      <div style={{ display: tab === 'mistakes' ? 'block' : 'none' }}>
        <Mistakes
          onNavigate={onNavigate}
          active={Boolean(active) && tab === 'mistakes'}
          embedded
          speakOpts={speakOpts}
        />
      </div>
      <div style={{ display: tab === 'history' ? 'block' : 'none' }}>
        <HistoryPage
          onNavigate={onNavigate}
          active={Boolean(active) && tab === 'history'}
          embedded
          onDetailChange={setHistoryDetailOpen}
        />
      </div>
    </div>
  );
}

export default ReviewHub;
