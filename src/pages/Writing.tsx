import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  History,
  KeyRound,
  Languages,
  PencilLine,
  Sparkles,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import { api, formatTime, kindLabel, post } from '../api';
import type { NavigateFn, Settings, Status, WritingCheck, WritingResult } from '../types';
import { ContextNotice, ErrorBanner, PageHeader, ScoreBar, Spinner } from '../components/ui';
import { speak } from '../lib/speech';

type Kind = 'correct' | 'translate' | 'polish';
type ResultTab = 'corrected' | 'original' | 'explanation';

const KINDS: {
  id: Kind;
  label: string;
  icon: LucideIcon;
  desc: string;
  placeholder: string;
  action: string;
  resultLabel: string;
}[] = [
  {
    id: 'correct',
    label: '英文批改',
    icon: PencilLine,
    desc: '修改语法、拼写和表达',
    placeholder: 'Paste your English writing here...\n例如：Yesterday I go to the park and meet my friend, we are very happy.',
    action: '开始批改',
    resultLabel: '修改后',
  },
  {
    id: 'translate',
    label: '中译英',
    icon: Languages,
    desc: '把中文翻译成地道英文',
    placeholder: '输入中文，例如：我昨天去公园散步，顺便买了一杯咖啡。',
    action: '开始翻译',
    resultLabel: '翻译结果',
  },
  {
    id: 'polish',
    label: '润色升级',
    icon: Sparkles,
    desc: '让英文更自然、更高级',
    placeholder: 'Paste your English text to make it sound more natural...\n例如：I think this plan is very good and I agree with it.',
    action: '开始润色',
    resultLabel: '润色后',
  },
];

const RESULT_TABS: { id: ResultTab; label: string }[] = [
  { id: 'corrected', label: '修改后' },
  { id: 'original', label: '原文' },
  { id: 'explanation', label: '修改说明' },
];

export default function Writing({
  settings,
  status,
  active = true,
  onNavigate,
  onBack,
}: {
  settings: Settings;
  status: Status;
  active?: boolean;
  onNavigate: NavigateFn;
  onBack?: () => void;
}) {
  const [kind, setKind] = useState<Kind>('correct');
  const [text, setText] = useState('');
  const [level, setLevel] = useState(settings.level);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<WritingResult | null>(null);
  const [resultInput, setResultInput] = useState('');
  const [resultTab, setResultTab] = useState<ResultTab>('corrected');
  const [history, setHistory] = useState<WritingCheck[]>([]);
  const [copied, setCopied] = useState('');
  const resultRef = useRef<HTMLElement | null>(null);

  const speakOpts = { rate: settings.voiceRate, voiceName: settings.voiceName };
  const activeKind = KINDS.find((k) => k.id === kind) ?? KINDS[0];
  const ActiveIcon = activeKind.icon;

  const loadHistory = async () => {
    try {
      const res = await api<{ checks: WritingCheck[] }>('/writing/history');
      setHistory(res.checks);
    } catch {
      // history is non-critical
    }
  };

  useEffect(() => {
    if (!active) return;
    void loadHistory();
  }, [active]);

  useEffect(() => {
    if (!result || !active || window.innerWidth > 900) return;
    const timer = window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [result, active]);

  const submit = async () => {
    if (!text.trim()) {
      setError('请先输入一些内容。');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const submitted = text;
      const res = await post<{ result: WritingResult }>('/writing/check', {
        kind,
        text: submitted,
        level,
      });
      setResult(res.result);
      setResultInput(submitted);
      setResultTab('corrected');
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : '处理失败');
    } finally {
      setLoading(false);
    }
  };

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? '' : c)), 1600);
    } catch {
      setError('复制失败，请手动选择文本复制。');
    }
  };

  const selectKind = (next: Kind) => {
    setKind(next);
    setResult(null);
    setResultInput('');
    setResultTab('corrected');
  };

  const openHistory = (check: WritingCheck) => {
    if (!check.result) return;
    setText(check.input);
    setResult(check.result);
    setResultInput(check.input);
    setResultTab('corrected');
    if (['correct', 'translate', 'polish'].includes(check.kind)) {
      setKind(check.kind as Kind);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="page writing-page">
      <PageHeader
        eyebrow="WRITING STUDIO"
        title="写作批改"
        desc="在专注的写作区里练习表达，AI 逐条解释每一处修改。"
        onBack={onBack}
      />

      <ErrorBanner message={error} onClose={() => setError('')} />

      <div className="mode-bar">
        <div className="mode-switch" role="tablist" aria-label="写作模式">
          {KINDS.map((k) => {
            const Icon = k.icon;
            const activeMode = kind === k.id;
            return (
              <button
                key={k.id}
                className={`mode-option ${activeMode ? 'active' : ''}`}
                onClick={() => selectKind(k.id)}
                role="tab"
                aria-selected={activeMode}
              >
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                <span>{k.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mode-desc">{activeKind.desc}</p>
      </div>

      <div className={`writing-workspace ${result ? 'has-result' : ''}`}>
        <section className="surface editor-card" aria-label="写作编辑区">
          <div className="editor-head">
            <span className="editor-head-title">
              <ActiveIcon size={17} strokeWidth={1.8} aria-hidden="true" /> {activeKind.label}
            </span>
            <span className="editor-head-desc">{activeKind.desc}</span>
          </div>

          {!status.keyConfigured && (
            <ContextNotice icon={KeyRound}>
              批改、翻译和润色需要连接 OpenCode API Key。
            </ContextNotice>
          )}

          <textarea
            className="writing-textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={activeKind.placeholder}
            rows={9}
            maxLength={5000}
            aria-label="输入要处理的文本"
          />

          <div className="editor-foot">
            <div className="field inline">
              <label htmlFor="writing-level">目标等级</label>
              <select
                id="writing-level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              >
                <option value="A2">A2 · 基础</option>
                <option value="B1">B1 · 进阶</option>
                <option value="B2">B2 · 中高级</option>
                <option value="C1">C1 · 高级</option>
              </select>
            </div>
            <span className="char-count">{text.length} / 5000</span>
            {status.keyConfigured ? (
              <button
                className="btn primary"
                onClick={() => void submit()}
                disabled={loading || !text.trim()}
              >
                {loading ? (
                  <>
                    <Spinner /> AI 正在思考…
                  </>
                ) : (
                  <>
                    <ActiveIcon size={16} aria-hidden="true" /> {activeKind.action}
                  </>
                )}
              </button>
            ) : (
              <button className="btn primary" onClick={() => onNavigate('settings')}>
                <KeyRound size={16} aria-hidden="true" /> 配置 API Key
              </button>
            )}
          </div>
        </section>

        {result && (
          <section
            ref={resultRef}
            className="surface result-card"
            aria-label="批改结果"
            aria-live="polite"
          >
            <div className="result-card-head">
              <div>
                <div className="eyebrow">FEEDBACK</div>
                <h2>批改结果</h2>
              </div>
              <div className="result-tools">
                {result.cefr && <span className="cefr-badge">CEFR {result.cefr}</span>}
              </div>
            </div>

            <div className="result-segments" role="tablist" aria-label="批改结果视图">
              {RESULT_TABS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={resultTab === t.id}
                  className={`result-segment ${resultTab === t.id ? 'active' : ''}`}
                  onClick={() => setResultTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div
              className={`result-panel result-panel-corrected ${
                resultTab === 'corrected' ? 'active' : ''
              }`}
            >
              <div className="result-panel-head">
                <h3>{activeKind.resultLabel}</h3>
                <div className="result-tools">
                  <button
                    className="icon-btn"
                    onClick={() => speak(result.corrected, speakOpts)}
                    title="朗读"
                    aria-label="朗读修改后文本"
                  >
                    <Volume2 size={17} />
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => void copy('corrected', result.corrected)}
                    title="复制"
                    aria-label="复制修改后文本"
                  >
                    {copied === 'corrected' ? <Check size={17} /> : <Copy size={17} />}
                  </button>
                </div>
              </div>

              <p className="result-text">{result.corrected}</p>

              <div className="result-scores">
                <ScoreBar label="语法" value={result.scores.grammar} />
                <ScoreBar label="词汇" value={result.scores.vocabulary} />
                <ScoreBar label="自然度" value={result.scores.naturalness} />
              </div>

              {result.comments && (
                <div className="result-comments">
                  <Sparkles size={15} strokeWidth={1.8} aria-hidden="true" />
                  <p>{result.comments}</p>
                </div>
              )}
            </div>

            <div
              className={`result-panel result-panel-original ${
                resultTab === 'original' ? 'active' : ''
              }`}
            >
              <div className="result-panel-head">
                <h3>原文</h3>
              </div>
              <p className="result-text">{resultInput}</p>
            </div>

            <div
              className={`result-panel result-panel-explanation ${
                resultTab === 'explanation' ? 'active' : ''
              }`}
            >
              <div className="result-block">
                <div className="result-block-head">
                  <h3>逐条修改说明</h3>
                  <span className="result-block-meta">{result.issues.length} 处</span>
                </div>
                {result.issues.length > 0 ? (
                  <div className="issue-list">
                    {result.issues.map((issue, i) => (
                      <div key={i} className="issue-row">
                        <span className="issue-type">{issue.type || '修改'}</span>
                        <div className="issue-body">
                          <div className="diff-line">
                            {issue.original && <span className="mark-wrong">{issue.original}</span>}
                            {issue.original && issue.corrected && (
                              <ArrowRight size={13} aria-hidden="true" />
                            )}
                            {issue.corrected && (
                              <span className="mark-right">{issue.corrected}</span>
                            )}
                          </div>
                          {issue.explanation && (
                            <div className="correction-note">{issue.explanation}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="field-hint">这次没有需要逐条说明的修改。</p>
                )}
              </div>

              {result.polished && result.polished !== result.corrected && (
                <div className="polished-block">
                  <div className="result-block-head">
                    <h3>更地道的表达</h3>
                    <div className="result-tools">
                      <button
                        className="icon-btn small"
                        onClick={() => speak(result.polished, speakOpts)}
                        title="朗读"
                        aria-label="朗读更地道的表达"
                      >
                        <Volume2 size={15} />
                      </button>
                      <button
                        className="icon-btn small"
                        onClick={() => void copy('polished', result.polished)}
                        title="复制"
                        aria-label="复制更地道的表达"
                      >
                        {copied === 'polished' ? <Check size={15} /> : <Copy size={15} />}
                      </button>
                    </div>
                  </div>
                  <p className="result-text">{result.polished}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {history.length > 0 && (
        <section className="history-block" aria-labelledby="writing-history-heading">
          <div className="section-head">
            <h2 id="writing-history-heading">
              <History size={17} strokeWidth={1.8} aria-hidden="true" /> 最近记录
            </h2>
            <span>点击可重新查看结果</span>
          </div>
          <div className="list-surface">
            {history.map((h) => (
              <button key={h.id} className="history-row" onClick={() => openHistory(h)}>
                <span className="history-kind">{kindLabel(h.kind)}</span>
                <span className="history-snippet">{h.input}</span>
                <span className="history-time">{formatTime(h.createdAt)}</span>
                <ArrowRight size={15} className="history-arrow" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
