import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Search,
  SearchX,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { api, del, formatDate, post } from '../api';
import type { NavigateFn, Settings, Status, VocabWord } from '../types';
import {
  ContextNotice,
  EmptyState,
  ErrorBanner,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/ui';
import { speak } from '../lib/speech';

const TOPIC_SUGGESTIONS = ['日常口语', '职场沟通', '旅行出行', '美食餐厅', '情绪表达', '科技互联网', '校园生活'];

const RATINGS: { key: 'again' | 'hard' | 'good' | 'easy'; label: string; sub: string; cls: string }[] = [
  { key: 'again', label: '重来', sub: '10 分钟后再见', cls: 'again' },
  { key: 'hard', label: '困难', sub: '有点模糊', cls: 'hard' },
  { key: 'good', label: '一般', sub: '记得住', cls: 'good' },
  { key: 'easy', label: '简单', sub: '太熟了', cls: 'easy' },
];

export default function Vocab({
  settings,
  status,
  active = true,
  intent,
  onNavigate,
  onBack,
  onFocusChange,
}: {
  settings: Settings;
  status: Status;
  active?: boolean;
  intent?: { review: boolean; nonce: number };
  onNavigate: NavigateFn;
  onBack?: () => void;
  onFocusChange?: (focus: boolean) => void;
}) {
  const [dueWords, setDueWords] = useState<VocabWord[]>([]);
  const [allWords, setAllWords] = useState<VocabWord[]>([]);
  const [tab, setTab] = useState<'review' | 'library'>('review');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<'overview' | 'review'>('overview');
  const [reviewOrigin, setReviewOrigin] = useState<'overview' | 'app'>('overview');

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [rating, setRating] = useState(false);

  const [showGen, setShowGen] = useState(false);
  const [topic, setTopic] = useState('日常口语');
  const [genLevel, setGenLevel] = useState(settings.level);
  const [genCount, setGenCount] = useState(8);
  const [generating, setGenerating] = useState(false);
  const [genMsg, setGenMsg] = useState('');

  const [search, setSearch] = useState('');

  const speakOpts = { rate: settings.voiceRate, voiceName: settings.voiceName };
  const overviewScroll = useRef(0);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [due, all] = await Promise.all([
        api<{ words: VocabWord[] }>('/vocab?due=1'),
        api<{ words: VocabWord[] }>('/vocab'),
      ]);
      setDueWords(due.words);
      setAllWords(all.words);
      setIndex(0);
      setRevealed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!active) return;
    if (intent?.review) {
      setReviewOrigin('app');
      setView('review');
      window.scrollTo(0, 0);
    } else {
      setView('overview');
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, intent?.nonce]);

  useEffect(() => {
    onFocusChange?.(active && view === 'review');
  }, [active, view, onFocusChange]);

  const current = dueWords[index];
  const finished = dueWords.length > 0 && index >= dueWords.length;
  const libraryEmpty = allWords.length === 0;
  const dueRemaining = Math.max(0, dueWords.length - index);
  const mastered = allWords.filter((w) => w.repetitions >= 3 && w.intervalDays >= 14).length;

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allWords;
    return allWords.filter(
      (w) => w.word.toLowerCase().includes(q) || w.meaning.toLowerCase().includes(q),
    );
  }, [allWords, search]);

  const openGenerator = () => {
    setShowGen(true);
    setGenMsg('');
  };

  const enterReview = (origin: 'overview' | 'app') => {
    if (origin === 'overview') overviewScroll.current = window.scrollY;
    setReviewOrigin(origin);
    setIndex(0);
    setRevealed(false);
    setView('review');
    window.scrollTo(0, 0);
  };

  const goOverview = (nextTab?: 'review' | 'library') => {
    if (nextTab) setTab(nextTab);
    setView('overview');
    window.requestAnimationFrame(() => {
      window.scrollTo(0, nextTab ? 0 : overviewScroll.current || 0);
    });
  };

  const exitReview = () => {
    if (reviewOrigin === 'app' && onBack) {
      onBack();
      return;
    }
    goOverview();
  };

  const generate = async () => {
    if (!topic.trim()) {
      setError('请填写一个主题。');
      return;
    }
    setGenerating(true);
    setError('');
    setGenMsg('');
    try {
      const res = await post<{ added: VocabWord[]; skipped: number }>('/vocab/generate', {
        topic: topic.trim(),
        level: genLevel,
        count: genCount,
      });
      setGenMsg(
        `已加入 ${res.added.length} 个新词${res.skipped ? `，跳过 ${res.skipped} 个重复或无效词` : ''}`,
      );
      await load();
      if (res.added.length > 0) setTab('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败');
    } finally {
      setGenerating(false);
    }
  };

  const rate = async (value: 'again' | 'hard' | 'good' | 'easy') => {
    if (!current || rating) return;
    setRating(true);
    setError('');
    try {
      const res = await post<{ word: VocabWord }>(`/vocab/${current.id}/review`, { rating: value });
      setAllWords((prev) => prev.map((w) => (w.id === res.word.id ? res.word : w)));
      setIndex((i) => i + 1);
      setRevealed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存复习记录失败');
    } finally {
      setRating(false);
    }
  };

  const removeWord = async (word: VocabWord) => {
    if (!window.confirm(`确定从词库删除 "${word.word}" 吗？`)) return;
    try {
      await del(`/vocab/${word.id}`);
      setAllWords((prev) => prev.filter((w) => w.id !== word.id));
      setDueWords((prev) => prev.filter((w) => w.id !== word.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  };

  const createFirstButton = !showGen ? (
    status.keyConfigured ? (
      <button className="btn primary" onClick={openGenerator}>
        <Sparkles size={16} aria-hidden="true" /> 生成第一个词包
      </button>
    ) : (
      <button className="btn primary" onClick={() => onNavigate('settings')}>
        <KeyRound size={16} aria-hidden="true" /> 配置 API Key
      </button>
    )
  ) : undefined;

  /* ---------- Focus review mode (bottom navigation hidden) ---------- */
  if (view === 'review') {
    return (
      <div className="page vocab-focus">
        <div className="focus-header">
          <button className="icon-btn" onClick={exitReview} aria-label="退出复习">
            <ArrowLeft size={19} />
          </button>
          <div className="focus-heading">
            <span className="eyebrow">VOCABULARY</span>
            <span className="focus-title">单词复习</span>
          </div>
          <span className="focus-progress-text">
            {dueWords.length > 0 ? Math.min(index + 1, dueWords.length) : 0} / {dueWords.length}
          </span>
        </div>

        <ProgressBar value={Math.min(index, dueWords.length)} max={Math.max(1, dueWords.length)} tone="brand" />

        <ErrorBanner message={error} onClose={() => setError('')} />

        {loading && dueWords.length === 0 ? (
          <div className="loading-block">
            <Spinner size={20} /> 正在加载单词…
          </div>
        ) : dueWords.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="今天没有到期单词"
            desc="下一批单词到期时会出现在这里。"
          >
            <button className="btn primary" onClick={() => goOverview('review')}>
              返回单词本
            </button>
          </EmptyState>
        ) : finished ? (
          <EmptyState
            icon={CheckCircle2}
            title="今日复习完成"
            desc={`已复习 ${dueWords.length} 个单词，记忆会在合适的时间提醒你回来巩固。`}
          >
            <button className="btn primary" onClick={() => goOverview('library')}>
              <BookOpen size={16} aria-hidden="true" /> 查看词库
            </button>
            {!showGen && (
              <button
                className="btn ghost"
                onClick={() => {
                  setView('overview');
                  setTab('review');
                  openGenerator();
                }}
              >
                <Sparkles size={16} aria-hidden="true" /> 生成新词包
              </button>
            )}
          </EmptyState>
        ) : current ? (
          <div className="review-wrap">
            <article className="flashcard">
              <div className="flashcard-head">
                <span className="flashcard-topic">
                  {current.topic || '词汇'} · {current.level}
                </span>
                {current.partOfSpeech && (
                  <span className="flashcard-pos">{current.partOfSpeech}</span>
                )}
              </div>

              <div className="flashcard-word">
                <div className="flash-word">{current.word}</div>
                <div className="pronunciation-row">
                  {current.phonetic && <span className="flash-phonetic">{current.phonetic}</span>}
                  <button
                    className="icon-btn small"
                    onClick={() => speak(current.word, speakOpts)}
                    title="朗读单词"
                    aria-label="朗读单词"
                  >
                    <Volume2 size={16} />
                  </button>
                </div>
              </div>

              <div className="flashcard-detail">
                {!revealed ? (
                  <button className="btn primary reveal-btn" onClick={() => setRevealed(true)}>
                    显示释义
                  </button>
                ) : (
                  <div className="flash-revealed">
                    <div className="flash-meaning">{current.meaning}</div>
                    {current.example && (
                      <div className="flash-example">
                        <div className="flash-example-en">
                          <span>{current.example}</span>
                          <button
                            className="icon-btn small"
                            onClick={() => speak(current.example, speakOpts)}
                            title="朗读例句"
                            aria-label="朗读例句"
                          >
                            <Volume2 size={15} />
                          </button>
                        </div>
                        {current.exampleZh && (
                          <div className="flash-example-zh">{current.exampleZh}</div>
                        )}
                      </div>
                    )}
                    {current.collocations.length > 0 && (
                      <div className="flash-collocations">
                        <span className="flash-collocations-label">常用搭配</span>
                        <div className="chips">
                          {current.collocations.map((c) => (
                            <span key={c} className="tag">
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flashcard-footer">
                {revealed ? (
                  <div className="rating-row">
                    {RATINGS.map((r) => (
                      <button
                        key={r.key}
                        className={`rating-btn ${r.cls}`}
                        disabled={rating}
                        onClick={() => void rate(r.key)}
                      >
                        <strong>{r.label}</strong>
                        <span>{r.sub}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="flash-hint">先在心里回想它的意思，再翻面确认</p>
                )}
              </div>
            </article>
            <p className="review-hint">诚实评分，间隔重复才有效。</p>
          </div>
        ) : null}
      </div>
    );
  }

  /* ---------- Overview mode ---------- */
  return (
    <div className="page">
      <PageHeader
        eyebrow="VOCABULARY"
        title="单词本"
        desc="按主题积累实用词汇，用间隔重复把单词真正记牢。"
        onBack={onBack}
        actions={
          <>
            <button className="btn ghost small" onClick={() => void load()} disabled={loading}>
              {loading ? <Spinner size={14} /> : <RefreshCw size={14} />} 刷新
            </button>
            {showGen ? (
              <button className="btn ghost small" onClick={() => setShowGen(false)}>
                <X size={15} aria-hidden="true" /> 收起
              </button>
            ) : (
              <button className="btn ghost small" onClick={openGenerator}>
                <Sparkles size={15} aria-hidden="true" /> 生成词包
              </button>
            )}
          </>
        }
      />

      <ErrorBanner message={error} onClose={() => setError('')} />

      <section className="vocab-overview" aria-label="词库概况">
        <div className="vocab-stat">
          <span className="vocab-stat-value">{dueRemaining}</span>
          <span className="vocab-stat-label">待复习</span>
        </div>
        <div className="vocab-stat">
          <span className="vocab-stat-value">{mastered}</span>
          <span className="vocab-stat-label">已掌握</span>
        </div>
        <div className="vocab-stat">
          <span className="vocab-stat-value">{allWords.length}</span>
          <span className="vocab-stat-label">词库总数</span>
        </div>
      </section>

      {showGen && (
        <section className="surface gen-panel" aria-labelledby="gen-heading">
          <div className="gen-panel-head">
            <div>
              <h2 id="gen-heading">
                <Sparkles size={18} strokeWidth={1.8} aria-hidden="true" /> AI 生成词包
              </h2>
              <p>按主题和难度挑选一组实用单词，会自动避开词库里已有的词。</p>
            </div>
            <button className="icon-btn" onClick={() => setShowGen(false)} aria-label="收起生成词包">
              <X size={18} />
            </button>
          </div>

          {!status.keyConfigured && (
            <ContextNotice icon={KeyRound}>
              生成词包需要连接 OpenCode API Key；已有词库的复习不受影响。
            </ContextNotice>
          )}

          <div className="gen-form">
            <div className="field gen-topic">
              <label htmlFor="gen-topic">主题</label>
              <input
                id="gen-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="例如：咖啡店点单、远程办公、面试自我介绍"
                maxLength={80}
              />
              <div className="chips">
                {TOPIC_SUGGESTIONS.map((t) => (
                  <button
                    key={t}
                    className={`chip-btn ${topic === t ? 'active' : ''}`}
                    onClick={() => setTopic(t)}
                    type="button"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="gen-options">
              <div className="field">
                <label htmlFor="gen-level">难度</label>
                <select id="gen-level" value={genLevel} onChange={(e) => setGenLevel(e.target.value)}>
                  <option value="A2">A2 · 基础</option>
                  <option value="B1">B1 · 进阶</option>
                  <option value="B2">B2 · 中高级</option>
                  <option value="C1">C1 · 高级</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="gen-count">数量</label>
                <select
                  id="gen-count"
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                >
                  {[5, 8, 10, 12, 15].map((n) => (
                    <option key={n} value={n}>
                      {n} 个
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="gen-actions">
            {status.keyConfigured ? (
              <button className="btn primary" onClick={() => void generate()} disabled={generating}>
                {generating ? (
                  <>
                    <Spinner /> AI 正在挑选单词…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} aria-hidden="true" /> 生成词包
                  </>
                )}
              </button>
            ) : (
              <button className="btn primary" onClick={() => onNavigate('settings')}>
                <KeyRound size={16} aria-hidden="true" /> 配置 API Key
              </button>
            )}
            {genMsg && (
              <span className="gen-msg">
                <Check size={15} aria-hidden="true" /> {genMsg}
              </span>
            )}
          </div>
        </section>
      )}

      <div className="tabs" role="tablist" aria-label="单词本视图">
        <button
          className={`tab ${tab === 'review' ? 'active' : ''}`}
          onClick={() => setTab('review')}
          role="tab"
          aria-selected={tab === 'review'}
        >
          今日复习
          <span className="tab-count">{dueRemaining}</span>
        </button>
        <button
          className={`tab ${tab === 'library' ? 'active' : ''}`}
          onClick={() => setTab('library')}
          role="tab"
          aria-selected={tab === 'library'}
        >
          全部词库
          <span className="tab-count">{allWords.length}</span>
        </button>
      </div>

      {tab === 'review' && (
        <>
          {loading && dueWords.length === 0 && allWords.length === 0 ? (
            <div className="loading-block">
              <Spinner size={20} /> 正在加载单词…
            </div>
          ) : finished ? (
            <EmptyState
              icon={CheckCircle2}
              title="今日复习完成"
              desc={`已复习 ${dueWords.length} 个单词，记忆会在合适的时间提醒你回来巩固。`}
            >
              <button className="btn primary" onClick={() => setTab('library')}>
                <BookOpen size={16} aria-hidden="true" /> 查看词库
              </button>
              {!showGen && (
                <button className="btn ghost" onClick={openGenerator}>
                  <Sparkles size={16} aria-hidden="true" /> 生成新词包
                </button>
              )}
            </EmptyState>
          ) : dueWords.length === 0 ? (
            libraryEmpty ? (
              <EmptyState
                icon={BookOpen}
                title="词库还是空的"
                desc="从一个主题开始，让 AI 按你的等级挑一组马上能用的单词。"
              >
                {createFirstButton}
              </EmptyState>
            ) : (
              <EmptyState
                icon={CalendarCheck}
                title="今天没有到期单词"
                desc="下一批单词到期时会出现在这里。可以先去词库逛逛，或积累一些新词。"
              >
                <button className="btn ghost" onClick={() => setTab('library')}>
                  <BookOpen size={16} aria-hidden="true" /> 查看词库
                </button>
                {!showGen && (
                  <button className="btn ghost" onClick={openGenerator}>
                    <Sparkles size={16} aria-hidden="true" /> 生成新词包
                  </button>
                )}
              </EmptyState>
            )
          ) : (
            <div className="surface review-start-card">
              <div>
                <div className="eyebrow">TODAY&apos;S REVIEW</div>
                <h2>今日复习</h2>
                <p>{dueWords.length} 个单词到期，按间隔重复安排复习。</p>
              </div>
              <button className="btn primary" onClick={() => enterReview('overview')}>
                开始复习 <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'library' && (
        <div className="library">
          <div className="library-toolbar">
            <div className="search-box">
              <Search size={16} aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索单词或中文释义…"
                aria-label="搜索单词或中文释义"
              />
              {search && (
                <button className="icon-btn small" onClick={() => setSearch('')} aria-label="清空搜索">
                  <X size={14} />
                </button>
              )}
            </div>
            {!libraryEmpty && <span className="library-count">{filteredWords.length} 个单词</span>}
          </div>

          {loading && allWords.length === 0 ? (
            <div className="loading-block">
              <Spinner size={20} /> 正在加载词库…
            </div>
          ) : libraryEmpty ? (
            <EmptyState
              icon={BookOpen}
              title="词库还是空的"
              desc="从一个主题开始，让 AI 按你的等级挑一组马上能用的单词。"
            >
              {createFirstButton}
            </EmptyState>
          ) : filteredWords.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="没有找到匹配的单词"
              desc="换个关键词，或清空搜索查看全部词库。"
            >
              <button className="btn ghost" onClick={() => setSearch('')}>
                清空搜索
              </button>
            </EmptyState>
          ) : (
            <div className="word-list">
              {filteredWords.map((w) => {
                const isDue = new Date(w.dueAt).getTime() <= Date.now();
                return (
                  <div key={w.id} className="word-row">
                    <div className="word-main">
                      <div className="word-title">
                        <span className="word-text">{w.word}</span>
                        {w.phonetic && <span className="phonetic">{w.phonetic}</span>}
                        {w.partOfSpeech && <span className="word-pos">{w.partOfSpeech}</span>}
                      </div>
                      <div className="word-meaning">{w.meaning}</div>
                      {w.example && <div className="word-example">{w.example}</div>}
                    </div>
                    <div className="word-side">
                      <span className={`word-due ${isDue ? 'due' : ''}`}>
                        <span className="word-due-dot" aria-hidden="true" />
                        {isDue ? '待复习' : `下次 ${formatDate(w.dueAt)}`}
                      </span>
                      <button
                        className="icon-btn"
                        onClick={() => speak(w.word, speakOpts)}
                        title="朗读"
                        aria-label={`朗读 ${w.word}`}
                      >
                        <Volume2 size={16} />
                      </button>
                      <button
                        className="icon-btn danger"
                        onClick={() => void removeWord(w)}
                        title="删除"
                        aria-label={`删除 ${w.word}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
