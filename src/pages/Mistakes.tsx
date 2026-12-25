import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  MessageCircle,
  NotebookPen,
  PenLine,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api, del, formatTime, post } from '../api';
import type { Mistake, Page } from '../types';
import { EmptyState, ErrorBanner, PageHeader, Spinner } from '../components/ui';
import { speak } from '../lib/speech';

export default function Mistakes({
  onNavigate,
  speakOpts,
  embedded = false,
  active = true,
}: {
  onNavigate: (page: Page) => void;
  speakOpts: { rate: number; voiceName: string };
  embedded?: boolean;
  active?: boolean;
}) {
  const [allMistakes, setAllMistakes] = useState<Mistake[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true);
    api<{ mistakes: Mistake[] }>('/mistakes?all=1')
      .then((res) => {
        if (!cancelled) setAllMistakes(res.mistakes);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const toggleResolved = async (m: Mistake) => {
    try {
      await post(`/mistakes/${m.id}/resolve`, { resolved: !m.resolved });
      setAllMistakes((prev) =>
        prev.map((x) => (x.id === m.id ? { ...x, resolved: !m.resolved } : x)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    }
  };

  const remove = async (m: Mistake) => {
    if (!window.confirm('确定删除这条错题吗？')) return;
    try {
      await del(`/mistakes/${m.id}`);
      setAllMistakes((prev) => prev.filter((x) => x.id !== m.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  };

  const openCount = allMistakes.filter((m) => !m.resolved).length;
  const visible = showAll ? allMistakes : allMistakes.filter((m) => !m.resolved);

  const filterControls =
    allMistakes.length > 0 ? (
      <div className="filter-chips" role="tablist" aria-label="错题筛选">
        <button
          className={`filter-chip ${!showAll ? 'active' : ''}`}
          onClick={() => setShowAll(false)}
          role="tab"
          aria-selected={!showAll}
        >
          待巩固 <span className="filter-count">{openCount}</span>
        </button>
        <button
          className={`filter-chip ${showAll ? 'active' : ''}`}
          onClick={() => setShowAll(true)}
          role="tab"
          aria-selected={showAll}
        >
          全部 <span className="filter-count">{allMistakes.length}</span>
        </button>
      </div>
    ) : undefined;

  const body = (
    <>
      {embedded && filterControls && (
        <div className="embedded-toolbar">{filterControls}</div>
      )}
      <ErrorBanner message={error} onClose={() => setError('')} />

      {loading ? (
        <div className="loading-block">
          <Spinner size={20} /> 正在加载错题…
        </div>
      ) : allMistakes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="还没有错题记录"
          desc="去口语对练或写作批改练一练，AI 发现的表达问题会自动收集到这里。"
        >
          <button className="btn primary" onClick={() => onNavigate('roleplay')}>
            <MessageCircle size={16} aria-hidden="true" /> 去口语对练
          </button>
          <button className="btn ghost" onClick={() => onNavigate('writing')}>
            <PenLine size={16} aria-hidden="true" /> 写作批改
          </button>
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="所有错题都已掌握"
          desc="很好，这里已经清空了。新的修改建议会自动再收集进来。"
        >
          <button className="btn primary" onClick={() => onNavigate('roleplay')}>
            <MessageCircle size={16} aria-hidden="true" /> 再练一组口语
          </button>
          <button className="btn ghost" onClick={() => setShowAll(true)}>
            查看已掌握
          </button>
        </EmptyState>
      ) : (
        <div className="list-surface mistake-list">
          {visible.map((m) => (
            <article key={m.id} className={`mistake-row ${m.resolved ? 'resolved' : ''}`}>
              <div className="mistake-main">
                <div className="mistake-meta">
                  <span>{m.source || '练习'}</span>
                  <span className="meta-dot" aria-hidden="true" />
                  <span>{formatTime(m.createdAt)}</span>
                  {m.resolved && <span className="status-label ok">已掌握</span>}
                </div>
                <div className="diff-line">
                  <span className="mark-wrong">{m.original}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                  <span className="mark-right">{m.corrected}</span>
                </div>
                {m.explanation && <p className="correction-note">{m.explanation}</p>}
              </div>
              <div className="mistake-actions">
                <button
                  className="icon-btn"
                  onClick={() => speak(m.corrected, speakOpts)}
                  title="朗读正确表达"
                  aria-label="朗读正确表达"
                >
                  <Volume2 size={16} />
                </button>
                <button className="btn ghost small" onClick={() => void toggleResolved(m)}>
                  <Check size={15} aria-hidden="true" />
                  {m.resolved ? '重新标记' : '标记已掌握'}
                </button>
                <button
                  className="icon-btn danger"
                  onClick={() => void remove(m)}
                  title="删除"
                  aria-label="删除这条错题"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className={embedded ? 'mistakes-panel' : 'page'}>
      {!embedded && (
        <PageHeader
          eyebrow="MISTAKE BOOK"
          title="错题本"
          desc="口语和写作里被纠正过的表达会自动收集到这里，方便集中巩固。"
          actions={filterControls}
        />
      )}
      {body}
    </div>
  );
}
