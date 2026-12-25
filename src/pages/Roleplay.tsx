import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Lightbulb,
  Mic,
  MicOff,
  PencilLine,
  Send,
  Sparkles,
  Target,
  Volume2,
  X,
} from 'lucide-react';
import { api, levelLabel, post } from '../api';
import type {
  ChatMessage,
  ChatSession,
  Feedback,
  Page,
  Scenario,
  SessionSummary,
  Settings,
  Status,
} from '../types';
import { ErrorBanner, PageHeader, ScoreBar, Spinner } from '../components/ui';
import { ScenarioIcon } from '../components/ScenarioIcon';
import {
  getSpeechRecognitionCtor,
  speak,
  stopSpeaking,
  type SpeechRecognitionLike,
} from '../lib/speech';

type Category = '全部' | '生活' | '旅行' | '职场' | '日常' | '自定义';
const CATEGORIES: Category[] = ['全部', '生活', '旅行', '职场', '日常', '自定义'];

function matchesCategory(scenario: Scenario, category: Category): boolean {
  if (category === '全部') return true;
  if (category === '自定义') return scenario.tag === '自由' || scenario.id === 'custom';
  return scenario.tag === category;
}

function CoachNote({ feedback }: { feedback: Feedback }) {
  const [expanded, setExpanded] = useState(false);
  const hasContent =
    feedback.praise ||
    feedback.corrections.length > 0 ||
    feedback.betterPhrases.length > 0 ||
    feedback.newWords.length > 0;
  if (!hasContent) return null;

  const summaryParts = [
    feedback.corrections.length > 0 ? `${feedback.corrections.length} 处修改` : '',
    feedback.betterPhrases.length > 0 ? `${feedback.betterPhrases.length} 地道表达` : '',
    feedback.newWords.length > 0 ? `${feedback.newWords.length} 新词` : '',
  ].filter(Boolean);
  const summary = summaryParts.length > 0 ? summaryParts.join(' · ') : '查看反馈';

  return (
    <div className={`coach-note ${expanded ? 'expanded' : ''}`}>
      <button
        type="button"
        className="coach-note-toggle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="coach-note-head">
          <Sparkles size={14} strokeWidth={1.8} aria-hidden="true" /> 教练点评
        </span>
        <span className="coach-note-summary">{summary}</span>
        {expanded ? (
          <ChevronUp size={16} aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>

      {!expanded && feedback.praise && <p className="coach-preview">{feedback.praise}</p>}

      {expanded && (
        <div className="coach-note-body">
          {feedback.praise && <p className="coach-praise">{feedback.praise}</p>}
          {feedback.corrections.length > 0 && (
            <div className="coach-block">
              <div className="coach-label">
                <PencilLine size={13} strokeWidth={1.8} aria-hidden="true" /> 修改建议
              </div>
              {feedback.corrections.map((c, i) => (
                <div key={i} className="correction">
                  <div className="correction-line">
                    <span className="orig">{c.original}</span>
                    <ArrowRight size={13} aria-hidden="true" />
                    <span className="corr">{c.corrected}</span>
                  </div>
                  {c.explanation && <div className="correction-note">{c.explanation}</div>}
                </div>
              ))}
            </div>
          )}
          {feedback.betterPhrases.length > 0 && (
            <div className="coach-block">
              <div className="coach-label">
                <Lightbulb size={13} strokeWidth={1.8} aria-hidden="true" /> 更地道的说法
              </div>
              {feedback.betterPhrases.map((p, i) => (
                <div key={i} className="better-phrase">
                  <span className="phrase-en">{p.phrase}</span>
                  {p.note && <span className="phrase-note">{p.note}</span>}
                </div>
              ))}
            </div>
          )}
          {feedback.newWords.length > 0 && (
            <div className="coach-block">
              <div className="coach-label">
                <Bookmark size={13} strokeWidth={1.8} aria-hidden="true" /> 新词积累
              </div>
              <div className="coach-words">
                {feedback.newWords.map((w, i) => (
                  <span key={i} className="coach-word">
                    <strong>{w.word}</strong> {w.meaning}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Roleplay({
  settings,
  status,
  active = true,
  onNavigate,
  onBack,
}: {
  settings: Settings;
  status: Status;
  active?: boolean;
  onNavigate: (page: Page) => void;
  onBack?: () => void;
}) {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState('cafe');
  const [category, setCategory] = useState<Category>('全部');
  const [customScenario, setCustomScenario] = useState('');
  const [level, setLevel] = useState(settings.level);
  const [starting, setStarting] = useState(false);

  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [error, setError] = useState('');
  const [voiceOn, setVoiceOn] = useState(settings.autoSpeak);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseInputRef = useRef('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const pickerScrollRef = useRef<number | null>(null);

  const speakOpts = { rate: settings.voiceRate, voiceName: settings.voiceName };

  useEffect(() => {
    api<{ scenarios: Scenario[] }>('/scenarios')
      .then((res) => setScenarios(res.scenarios))
      .catch((err) => setError(err instanceof Error ? err.message : '加载场景失败'));
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!session || !active) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, pendingText, sending, session, active]);

  useEffect(() => {
    if (!showSummary) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [showSummary]);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  };

  const toggleListening = () => {
    if (listening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceHint('当前浏览器不支持语音识别，请使用 Chrome / Edge，或直接用文字输入。');
      return;
    }
    stopSpeaking();
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    baseInputRef.current = input ? input.trimEnd() + ' ' : '';
    rec.onstart = () => {
      setListening(true);
      setVoiceHint('');
    };
    rec.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setInput(baseInputRef.current + transcript);
    };
    rec.onerror = (event: any) => {
      const code = String(event?.error || 'unknown');
      const map: Record<string, string> = {
        'not-allowed': '麦克风权限被拒绝，请在浏览器地址栏允许使用麦克风。',
        'service-not-allowed': '浏览器禁止了语音识别服务。',
        'no-speech': '没有听到声音，再试一次吧。',
        'audio-capture': '没有检测到麦克风设备。',
        network: '语音识别需要联网（Chrome/Edge 在国内可能需要代理），也可以直接用文字输入。',
        aborted: '',
      };
      const msg = map[code] ?? `语音识别出错：${code}`;
      if (msg) setVoiceHint(msg);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setVoiceHint('语音识别启动失败，请再试一次。');
      setListening(false);
    }
  };

  const resetChat = () => {
    stopListening();
    stopSpeaking();
    setSession(null);
    setMessages([]);
    setSummary(null);
    setShowSummary(false);
    setInput('');
    setPendingText('');
    setError('');
    setVoiceHint('');
    window.requestAnimationFrame(() => {
      if (pickerScrollRef.current !== null) {
        window.scrollTo(0, pickerScrollRef.current);
      }
    });
  };

  const start = async () => {
    if (selectedId === 'custom' && !customScenario.trim()) {
      setError('请先描述你的自定义场景。');
      return;
    }
    setStarting(true);
    setError('');
    setVoiceHint('');
    try {
      pickerScrollRef.current = window.scrollY;
      const res = await post<{ session: ChatSession; messages: ChatMessage[] }>('/chat/start', {
        scenarioId: selectedId,
        customScenario,
        level,
      });
      setSession(res.session);
      setMessages(res.messages);
      setSummary(null);
      setShowSummary(false);
      setInput('');
      window.scrollTo(0, 0);
      const opening = res.messages.find((m) => m.role === 'assistant');
      if (voiceOn && opening) speak(opening.content, speakOpts);
    } catch (err) {
      setError(err instanceof Error ? err.message : '开始对话失败');
    } finally {
      setStarting(false);
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending || !session) return;
    stopListening();
    setSending(true);
    setError('');
    setPendingText(text);
    setInput('');
    try {
      const res = await post<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(
        `/chat/${session.id}/message`,
        { text },
      );
      setPendingText('');
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      if (voiceOn) speak(res.assistantMessage.content, speakOpts);
    } catch (err) {
      setPendingText('');
      setInput(text);
      setError(err instanceof Error ? err.message : '发送失败');
    } finally {
      setSending(false);
    }
  };

  const finish = async () => {
    if (!session) return;
    stopListening();
    stopSpeaking();
    setFinishing(true);
    setError('');
    try {
      const res = await post<{ summary: SessionSummary; session: ChatSession }>(
        `/chat/${session.id}/finish`,
      );
      setSummary(res.summary);
      setSession(res.session);
      setShowSummary(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '复盘失败');
    } finally {
      setFinishing(false);
    }
  };

  const exitChat = () => {
    if (messages.length > 1 && !window.confirm('退出当前对话？聊天记录会保存在历史记录里。')) return;
    resetChat();
  };

  if (!session) {
    const speechSupported = Boolean(getSpeechRecognitionCtor());
    const filteredScenarios = scenarios.filter((s) => matchesCategory(s, category));
    const selectedScenario = scenarios.find((s) => s.id === selectedId);
    const canStart =
      !starting && (selectedId !== 'custom' || customScenario.trim().length > 0);

    const chooseCategory = (next: Category) => {
      setCategory(next);
      const list = scenarios.filter((s) => matchesCategory(s, next));
      if (list.length > 0 && !list.some((s) => s.id === selectedId)) {
        setSelectedId(list[0].id);
      }
      setError('');
    };

    return (
      <div className="page">
        <PageHeader
          eyebrow="SPEAKING STUDIO"
          title="口语对练"
          desc="选一个真实场景，和 AI 用英语自然聊起来，每轮都有即时点评。"
          onBack={onBack}
        />
        <ErrorBanner message={error} onClose={() => setError('')} />
        {voiceHint && (
          <div className="banner info">
            <span>{voiceHint}</span>
            <button className="banner-close" onClick={() => setVoiceHint('')}>
              ×
            </button>
          </div>
        )}

        <div className="studio-toolbar">
          <div className="toolbar-control">
            <label htmlFor="roleplay-level" className="toolbar-label">
              英语等级
            </label>
            <select
              id="roleplay-level"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
            >
              <option value="A2">A2 · 基础</option>
              <option value="B1">B1 · 进阶</option>
              <option value="B2">B2 · 中高级</option>
              <option value="C1">C1 · 高级</option>
            </select>
          </div>

          <label className="switch-label">
            <input
              type="checkbox"
              checked={voiceOn}
              onChange={(e) => setVoiceOn(e.target.checked)}
            />
            <span className="switch" />
            <span>自动朗读 AI 回复</span>
          </label>

          <div className={`voice-status ${speechSupported ? 'ok' : 'off'}`}>
            <span className="voice-status-dot" aria-hidden="true" />
            <span>{speechSupported ? '语音输入可用' : '当前浏览器不支持语音输入'}</span>
          </div>
        </div>

        <div className="category-row" role="tablist" aria-label="场景分类">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              className={`filter-chip ${category === cat ? 'active' : ''}`}
              onClick={() => chooseCategory(cat)}
              role="tab"
              aria-selected={category === cat}
            >
              {cat}
            </button>
          ))}
        </div>

        {scenarios.length === 0 ? (
          <div className="loading-block">
            <Spinner size={20} /> 正在加载场景…
          </div>
        ) : (
          <div className="scenario-grid">
            {filteredScenarios.map((s) => {
              const selected = selectedId === s.id;
              return (
                <button
                  key={s.id}
                  className={`scenario-card ${selected ? 'selected' : ''}`}
                  onClick={() => setSelectedId(s.id)}
                  aria-pressed={selected}
                >
                  <div className="scenario-card-head">
                    <span className="icon-tile">
                      <ScenarioIcon scenarioId={s.id} size={20} />
                    </span>
                    <span className="scenario-tag">{s.id === 'custom' ? '自定义' : s.tag}</span>
                    {selected && (
                      <span className="scenario-check" aria-hidden="true">
                        <Check size={14} />
                      </span>
                    )}
                  </div>
                  <h3>{s.title}</h3>
                  <p>{s.description}</p>
                </button>
              );
            })}
          </div>
        )}

        {selectedId === 'custom' && (
          <div className="surface custom-scenario">
            <div className="field">
              <label htmlFor="custom-scenario">描述你的场景</label>
              <textarea
                id="custom-scenario"
                rows={3}
                value={customScenario}
                onChange={(e) => setCustomScenario(e.target.value)}
                placeholder="例如：我在国外租房，和房东讨论合同细节和押金…"
                maxLength={600}
              />
              <span className="field-hint">
                写清你的身份、对方角色和想聊的事，AI 会自然进入角色。
              </span>
            </div>
          </div>
        )}

        <div className="start-dock">
          <div className="start-dock-info">
            <span className="start-dock-label">已选择</span>
            {selectedScenario ? (
              <>
                <span className="icon-tile small">
                  <ScenarioIcon scenarioId={selectedScenario.id} size={16} />
                </span>
                <span className="start-dock-title">{selectedScenario.title}</span>
              </>
            ) : (
              <span className="start-dock-title">选择一个场景</span>
            )}
            <span className="start-dock-meta">
              {!status.keyConfigured
                ? '配置 API Key 后即可开始 AI 对话'
                : levelLabel(level)}
            </span>
          </div>
          {status.keyConfigured ? (
            <button
              className="btn primary start-btn"
              onClick={() => void start()}
              disabled={!canStart}
            >
              {starting ? (
                <>
                  <Spinner /> 正在进入场景…
                </>
              ) : (
                <>
                  开始对话 <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          ) : (
            <button
              className="btn primary start-btn"
              onClick={() => onNavigate('settings')}
            >
              <KeyRound size={16} aria-hidden="true" /> 配置 API Key
            </button>
          )}
        </div>
      </div>
    );
  }

  const SessionIcon = <ScenarioIcon scenarioId={session.scenarioId} size={18} />;

  return (
    <div className="page chat-page">
      <div className="chat-header">
        <button className="icon-btn" onClick={exitChat} title="退出对话" aria-label="退出对话">
          <ArrowLeft size={19} />
        </button>
        <div className="chat-title">
          <span className="icon-tile small">{SessionIcon}</span>
          <div>
            <h2>{session.scenarioTitle}</h2>
            <span className="chat-meta">
              {levelLabel(session.level)}
              <span className="chat-mode">
                {' '}
                · {session.scenarioId === 'custom' ? '自定义场景' : '角色扮演'}
              </span>
            </span>
          </div>
        </div>
        <div className="chat-actions">
          <label className="switch-label compact">
            <input
              type="checkbox"
              checked={voiceOn}
              onChange={(e) => setVoiceOn(e.target.checked)}
            />
            <span className="switch" />
            <span>自动朗读</span>
          </label>
          <button
            className="btn ghost small"
            onClick={() => void finish()}
            disabled={finishing || messages.length < 2}
            title={messages.length < 2 ? '先聊两句再复盘' : '结束并生成复盘'}
          >
            {finishing ? (
              <>
                <Spinner size={14} /> 复盘中…
              </>
            ) : (
              <>
                <Sparkles size={15} aria-hidden="true" /> 结束复盘
              </>
            )}
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onClose={() => setError('')} />
      {voiceHint && (
        <div className="banner info">
          <span>{voiceHint}</span>
          <button className="banner-close" onClick={() => setVoiceHint('')}>
            ×
          </button>
        </div>
      )}

      <div className="chat-messages" role="log" aria-live="polite">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="msg-row user">
              <div className="bubble user">{m.content}</div>
            </div>
          ) : (
            <div key={m.id} className="msg-row assistant">
              <div className="avatar">{SessionIcon}</div>
              <div className="assistant-col">
                <div className="bubble assistant">
                  <span>{m.content}</span>
                  <button
                    className="icon-btn small bubble-speak"
                    onClick={() => speak(m.content, speakOpts)}
                    title="朗读"
                    aria-label="朗读这条回复"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {m.feedback && <CoachNote feedback={m.feedback} />}
              </div>
            </div>
          ),
        )}

        {pendingText && (
          <div className="msg-row user">
            <div className="bubble user pending">{pendingText}</div>
          </div>
        )}
        {sending && (
          <div className="msg-row assistant">
            <div className="avatar">{SessionIcon}</div>
            <div className="bubble assistant typing">
              <span className="typing-label">教练正在回复</span>
              <span className="typing-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {listening && (
        <div className="listening-indicator" role="status">
          <span className="listening-dot" aria-hidden="true" /> 正在听你说英语，说完后点一下麦克风停止
        </div>
      )}

      <div className={`composer ${listening ? 'is-listening' : ''}`}>
        <button
          className={`mic-btn ${listening ? 'listening' : ''}`}
          onClick={toggleListening}
          title={listening ? '停止语音输入' : '语音输入（英语）'}
          aria-label={listening ? '停止语音输入' : '语音输入'}
          disabled={sending}
          type="button"
        >
          {listening ? <MicOff size={19} /> : <Mic size={19} />}
        </button>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={
            listening
              ? '正在识别你的英语…'
              : '用英语回复，或点左侧麦克风说话'
          }
          aria-label="输入英语回复"
          rows={1}
          disabled={sending}
        />
        <button
          className="btn primary send-btn"
          onClick={() => void send()}
          disabled={sending || !input.trim()}
          title="发送"
          aria-label="发送消息"
        >
          {sending ? <Spinner size={16} /> : <Send size={17} />}
        </button>
      </div>
      <div className="composer-hint">
        <span>Enter 发送 · Shift+Enter 换行</span>
        <span>点击麦克风进行英语语音输入</span>
      </div>

      {showSummary && summary && createPortal(
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSummary(false);
          }}
        >
          <div className="modal summary-modal" role="dialog" aria-modal="true" aria-labelledby="summary-title">
            <div className="summary-head">
              <div>
                <div className="eyebrow">SESSION REVIEW</div>
                <h2 id="summary-title">本次练习复盘</h2>
                <p className="muted">
                  <ScenarioIcon scenarioId={session.scenarioId} size={15} /> {session.scenarioTitle}
                </p>
              </div>
              <button
                className="icon-btn"
                onClick={() => setShowSummary(false)}
                title="关闭"
                aria-label="关闭复盘"
              >
                <X size={19} />
              </button>
            </div>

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
                      <button
                        className="icon-btn small"
                        onClick={() => speak(p.phrase, speakOpts)}
                        title="朗读"
                        aria-label={`朗读 ${p.phrase}`}
                      >
                        <Volume2 size={15} />
                      </button>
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

            <div className="modal-actions">
              <button className="btn ghost" onClick={() => resetChat()}>
                换个场景
              </button>
              <button className="btn primary" onClick={() => setShowSummary(false)}>
                继续聊
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
