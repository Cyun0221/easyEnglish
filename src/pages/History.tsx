import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  ChevronRight,
  MessageCircle,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { api, del, formatTime, levelLabel } from '../api';
import type { ChatMessage, ChatSession, Page, SessionSummary } from '../types';
import { EmptyState, ErrorBanner, PageHeader, ScoreBar, Spinner } from '../components/ui';
import { ScenarioIcon } from '../components/ScenarioIcon';

function SummaryBlock({ summary }: { summary: SessionSummary }) {
  return (
    <div className="history-summary">
      <p className="summary-overview">{summary.overview}</p>
      <div className="summary-ratings">
        <ScoreBar label="语法" value={summary.ratings.grammar} />
        <ScoreBar label="词汇" value={summary.ratings.vocabulary} />
        <ScoreBar label="流利度" value={summary.ratings.fluency} />
      </div>
      <div className="summary-grid">
        <div>
          <h3>
            <Sparkles size={15} strokeWidth={1.8} aria-hidden="true" /> 做得好的地方
          </h3>
          <ul>
            {summary.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>
            <Target size={15} strokeWidth={1.8} aria-hidden="true" /> 可以提升的地方
          </h3>
          <ul>
            {summary.improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
      {summary.keyPhrases.length > 0 && (
        <div className="summary-section">
          <h3>
            <Bookmark size={15} strokeWidth={1.8} aria-hidden="true" /> 值得记住的表达
          </h3>
          <div className="key-phrases">
            {summary.keyPhrases.map((p, i) => (
              <div key={i} className="key-phrase">
                <div>
                  <strong>{p.phrase}</strong>
                  <span>{p.meaning}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {summary.practicePlan.length > 0 && (
        <div className="summary-section">
          <h3>
            <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" /> 下一步练习
          </h3>
          <ul>
            {summary.practicePlan.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Transcript({ messages }: { messages: ChatMessage[] }) {
  return (
    <div className="transcript">
      {messages.map((m) => (
        <div key={m.id} className={`transcript-row ${m.role}`}>
          <div className={`bubble ${m.role}`}>{m.content}</div>
          {m.feedback && m.feedback.corrections.length > 0 && (
            <div className="transcript-feedback">
              {m.feedback.corrections.map((c, i) => (
                <div key={i} className="correction">
                  <div className="diff-line">
                    <span className="mark-wrong">{c.original}</span>
                    <ArrowRight size={12} aria-hidden="true" />
                    <span className="mark-right">{c.corrected}</span>
                  </div>
                  {c.explanation && <div className="correction-note">{c.explanation}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function HistoryPage({
  onNavigate,
  embedded = false,
  active = true,
  openRequest,
  onDetailChange,
  onBackFromDetail,
}: {
  onNavigate?: (page: Page) => void;
  embedded?: boolean;
  active?: boolean;
  openRequest?: { sessionId: number; nonce: number } | null;
  onDetailChange?: (open: boolean) => void;
  onBackFromDetail?: () => void;
}) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ session: ChatSession; messages: ChatMessage[] } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const listScrollRef = useRef(0);

  const loadDetailOnly = async (id: number, cancelledRef?: { value: boolean }) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await api<{ session: ChatSession; messages: ChatMessage[] }>(`/sessions/${id}`);
      if (!cancelledRef?.value) setDetail(res);
    } catch (err) {
      if (!cancelledRef?.value) {
        setError(err instanceof Error ? err.message : '加载失败');
      }
    } finally {
      if (!cancelledRef?.value) setDetailLoading(false);
    }
  };

  const openSession = async (id: number, fromRequest = false) => {
    if (!mobileDetailOpen) listScrollRef.current = window.scrollY;
    setSelectedId(id);
    setDetailLoading(true);
    setError('');
    try {
      const res = await api<{ session: ChatSession; messages: ChatMessage[] }>(`/sessions/${id}`);
      setDetail(res);
      setMobileDetailOpen(true);
      onDetailChange?.(true);
      if (fromRequest || window.innerWidth <= 900) {
        window.scrollTo(0, 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
      setMobileDetailOpen(false);
      onDetailChange?.(false);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!active) return;
    const cancelled = { value: false };
    const run = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api<{ sessions: ChatSession[] }>('/sessions');
        if (cancelled.value) return;
        setSessions(res.sessions);
        if (openRequest) {
          await openSession(openRequest.sessionId, true);
        } else if (res.sessions.length > 0) {
          await loadDetailOnly(res.sessions[0].id, cancelled);
        } else {
          setDetail(null);
          setSelectedId(null);
          setMobileDetailOpen(false);
          onDetailChange?.(false);
        }
      } catch (err) {
        if (!cancelled.value) {
          setError(err instanceof Error ? err.message : '加载失败');
        }
      } finally {
        if (!cancelled.value) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled.value = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, openRequest?.nonce]);

  useEffect(() => {
    if (!active) setMobileDetailOpen(false);
  }, [active]);

  const handleBack = () => {
    if (onBackFromDetail) {
      onBackFromDetail();
      return;
    }
    setMobileDetailOpen(false);
    onDetailChange?.(false);
    window.requestAnimationFrame(() => {
      window.scrollTo(0, listScrollRef.current || 0);
    });
  };

  const remove = async (id: number) => {
    if (!window.confirm('确定删除这次对话记录吗？')) return;
    try {
      await del(`/sessions/${id}`);
      const remaining = sessions.filter((s) => s.id !== id);
      setSessions(remaining);
      if (selectedId === id) {
        setDetail(null);
        setSelectedId(null);
        setMobileDetailOpen(false);
        onDetailChange?.(false);
        if (remaining.length > 0) {
          await loadDetailOnly(remaining[0].id);
        }
        window.requestAnimationFrame(() => {
          window.scrollTo(0, listScrollRef.current || 0);
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  };

  const content = (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="HISTORY"
          title="历史记录"
          desc="回看每次口语练习的对话和复盘，看到自己的进步。"
        />
      )}
      <ErrorBanner message={error} onClose={() => setError('')} />

      {loading && sessions.length === 0 ? (
        <div className="loading-block">
          <Spinner size={20} /> 正在加载历史记录…
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="还没有练习记录"
          desc="完成一次口语对练后，对话和复盘会保存在这里。"
        >
          {onNavigate && (
            <button className="btn primary" onClick={() => onNavigate('roleplay')}>
              <MessageCircle size={16} aria-hidden="true" /> 开始口语对练
            </button>
          )}
        </EmptyState>
      ) : (
        <div className={`history-layout ${mobileDetailOpen ? 'mobile-detail-open' : ''}`}>
          <aside className="history-list" aria-label="练习列表">
            {sessions.map((s) => (
              <button
                key={s.id}
                className={`history-item ${selectedId === s.id ? 'active' : ''}`}
                onClick={() => void openSession(s.id)}
              >
                <span className="icon-tile small">
                  <ScenarioIcon scenarioId={s.scenarioId} size={17} />
                </span>
                <span className="history-item-body">
                  <span className="history-item-title">{s.scenarioTitle}</span>
                  <span className="history-item-sub">
                    {formatTime(s.createdAt)} · {s.level} · {s.summary ? '已复盘' : '未复盘'}
                  </span>
                </span>
                <ChevronRight size={15} className="history-chevron" aria-hidden="true" />
              </button>
            ))}
          </aside>

          <section className="history-detail surface" aria-label="练习详情">
            {detailLoading && !detail ? (
              <div className="loading-block">
                <Spinner size={20} /> 正在加载对话…
              </div>
            ) : detail ? (
              <>
                <div className="history-detail-head">
                  <div className="history-detail-title-row">
                    <button
                      type="button"
                      className="icon-btn history-detail-back"
                      onClick={handleBack}
                      aria-label="返回历史列表"
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <div>
                      <h2>
                        <span className="icon-tile small">
                          <ScenarioIcon scenarioId={detail.session.scenarioId} size={18} />
                        </span>
                        {detail.session.scenarioTitle}
                      </h2>
                      <span className="history-meta">
                        {formatTime(detail.session.createdAt)} ·{' '}
                        {levelLabel(detail.session.level)} · {detail.messages.length} 条消息
                      </span>
                    </div>
                  </div>
                  <button
                    className="icon-btn danger"
                    onClick={() => void remove(detail.session.id)}
                    title="删除记录"
                    aria-label="删除这条记录"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>

                {detail.session.summary ? (
                  <SummaryBlock summary={detail.session.summary} />
                ) : (
                  <div className="context-notice">
                    <MessageCircle size={16} strokeWidth={1.8} aria-hidden="true" />
                    <span>
                      这次对话还没有复盘。可以在口语对练里继续聊，然后点「结束复盘」生成。
                    </span>
                  </div>
                )}

                <div className="history-section-title">对话记录</div>
                <Transcript messages={detail.messages} />
              </>
            ) : (
              <div className="detail-placeholder">
                <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>选择左侧的一次练习查看复盘和对话。</span>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );

  return (
    <div
      className={
        embedded
          ? 'history-panel'
          : `page history-page ${mobileDetailOpen ? 'history-detail-open' : ''}`
      }
    >
      {content}
    </div>
  );
}
