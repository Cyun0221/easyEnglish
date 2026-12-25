import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Flame,
  KeyRound,
  MessageCircle,
  PenLine,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { api, formatTime, levelLabel } from '../api';
import type {
  Dashboard as DashboardData,
  NavigateFn,
  Page,
  Settings,
  Status,
  Usage,
  UsageMeter,
} from '../types';
import { ErrorBanner, PageHeader, Spinner } from '../components/ui';
import { LoopMark } from '../components/Brand';
import { LoopProgress } from '../components/LoopProgress';
import { ScenarioIcon } from '../components/ScenarioIcon';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function todayLabel(): string {
  const d = new Date();
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 周${week}`;
}

function UsageRow({ label, meter }: { label: string; meter?: UsageMeter }) {
  const percent = Math.min(100, Math.max(0, Number(meter?.percent) || 0));
  const limited = meter?.status === 'rate-limited';
  return (
    <div className="quota-row">
      <div className="quota-head">
        <span>{label}</span>
        <span className={limited ? 'quota-pct limited' : 'quota-pct'}>
          {limited ? '已达上限' : `${percent}%`}
        </span>
      </div>
      <div className="quota-bar">
        <div
          className={`quota-fill ${limited ? 'limited' : ''}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {meter?.resetsAt && <div className="quota-reset">重置于 {formatTime(meter.resetsAt)}</div>}
    </div>
  );
}

export default function Dashboard({
  settings,
  status,
  active = true,
  onNavigate,
}: {
  settings: Settings;
  status: Status;
  active?: boolean;
  onNavigate: NavigateFn;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const dash = await api<DashboardData>('/dashboard');
      setData(dash);
      if (status.keyConfigured) {
        try {
          setUsage(await api<Usage>('/usage'));
        } catch {
          setUsage({ ok: false, error: '暂时无法获取额度信息' });
        }
      } else {
        setUsage(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!active) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.keyConfigured, active]);

  const todayCount = data
    ? data.today.reviews + data.today.chatMessages + data.today.writingChecks
    : 0;
  const goal = settings.dailyGoal;
  const goalMet = todayCount >= goal;
  const remaining = Math.max(0, goal - todayCount);

  let mainAction: { label: string; page: Page; icon: typeof BookOpen; review?: boolean };
  if (goalMet) {
    if (data && data.dueWords > 0) {
      mainAction = { label: '继续复习', page: 'vocab', icon: BookOpen, review: true };
    } else if (!status.keyConfigured) {
      mainAction = { label: '配置 API Key', page: 'settings', icon: KeyRound };
    } else {
      mainAction = { label: '继续口语练习', page: 'roleplay', icon: MessageCircle };
    }
  } else if (data && data.dueWords > 0) {
    mainAction = { label: '开始复习', page: 'vocab', icon: BookOpen, review: true };
  } else if (!status.keyConfigured) {
    mainAction = { label: '配置 API Key', page: 'settings', icon: KeyRound };
  } else {
    mainAction = { label: '开始口语练习', page: 'roleplay', icon: MessageCircle };
  }

  const GoalIcon = mainAction.icon;
  const goMain = () => onNavigate(mainAction.page, mainAction.review ? { review: true } : undefined);

  const headline = goalMet
    ? '今日目标已达成'
    : todayCount === 0
      ? '今天，从一次练习开始'
      : `今天还差 ${remaining} 次练习`;

  const heroDesc = goalMet
    ? '节奏很好。可以继续巩固，也可以试试新的场景。'
    : todayCount === 0
      ? '哪怕只有五分钟，先开口或先记住一个词。'
      : '保持这个节奏，完成今天的练习目标。';

  const hasAnyData = data
    ? data.totalWords > 0 ||
      data.totalChatMessages > 0 ||
      data.totalWritingChecks > 0 ||
      data.sessionCount > 0 ||
      data.streak > 0
    : false;

  const recentSessions = data ? data.recentSessions.slice(0, 2) : [];

  return (
    <div className="page dashboard-page">
      <PageHeader
        eyebrow={todayLabel()}
        title={`${greeting()}，${settings.userName || '同学'} 👋`}
        desc="今天也来练两句英语吧，哪怕只有五分钟。"
        corner={
          <button
            className="btn ghost small refresh-btn"
            onClick={() => void load()}
            disabled={loading}
            aria-label="刷新学习数据"
          >
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />} 刷新
          </button>
        }
      />

      <ErrorBanner message={error} onClose={() => setError('')} />

      {loading && !data ? (
        <div className="loading-block">
          <Spinner size={20} /> 正在加载你的学习数据…
        </div>
      ) : data ? (
        <>
          <section className="hero-card" aria-labelledby="today-heading">
            <LoopMark size={300} strokeWidth={1} className="hero-watermark" />
            <div className="hero-content">
              <div className="hero-main">
                <div className="hero-info">
                  <div className="hero-eyebrow">今日学习</div>
                  <h2 id="today-heading">{headline}</h2>
                  <p className="hero-desc">{heroDesc}</p>
                  <div className="hero-meta">
                    <span>
                      <strong>{todayCount}</strong> / {goal} 次练习
                    </span>
                    <span className="meta-dot" aria-hidden="true" />
                    <span>{goalMet ? '目标已达成' : `还剩 ${remaining} 次`}</span>
                    <span className="meta-dot" aria-hidden="true" />
                    <span>{levelLabel(settings.level)}</span>
                  </div>
                  <p className="hero-breakdown">
                    今日：复习 {data.today.reviews} · 口语 {data.today.chatMessages} · 写作{' '}
                    {data.today.writingChecks}
                  </p>
                </div>
                <div className="hero-ring">
                  <LoopProgress value={todayCount} max={goal} />
                </div>
              </div>

              <div className="hero-actions">
                <button className="btn primary hero-primary" onClick={goMain}>
                  <GoalIcon size={17} aria-hidden="true" />
                  {mainAction.label}
                </button>
                {!status.keyConfigured && (
                  <div className="hero-onboarding">
                    <KeyRound size={15} strokeWidth={1.8} aria-hidden="true" />
                    <span>
                      {mainAction.page === 'settings'
                        ? '连接 OpenCode Go 后即可使用 AI 口语、词包与批改。'
                        : 'AI 口语、词包与批改尚未连接。'}
                    </span>
                    {mainAction.page !== 'settings' && (
                      <button className="text-btn" onClick={() => onNavigate('settings')}>
                        去配置
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section aria-labelledby="quick-heading">
            <div className="section-head">
              <h2 id="quick-heading">自由练习</h2>
              <span>选一种方式，开始今天的学习</span>
            </div>
            <div className="quick-grid quick-grid-3">
              <button className="quick-card" onClick={() => onNavigate('vocab')}>
                <span className="quick-icon tone-green">
                  <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="quick-body">
                  <span className="quick-title">背单词</span>
                  <span className="quick-desc">
                    {data.dueWords > 0 ? `${data.dueWords} 个单词待复习` : '按主题生成词包'}
                  </span>
                </span>
                <ArrowRight size={17} className="quick-arrow" aria-hidden="true" />
              </button>
              <button className="quick-card" onClick={() => onNavigate('roleplay')}>
                <span className="quick-icon tone-rose">
                  <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="quick-body">
                  <span className="quick-title">口语对练</span>
                  <span className="quick-desc">真实场景里开口说英语</span>
                </span>
                <ArrowRight size={17} className="quick-arrow" aria-hidden="true" />
              </button>
              <button className="quick-card" onClick={() => onNavigate('writing')}>
                <span className="quick-icon tone-sand">
                  <PenLine size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="quick-body">
                  <span className="quick-title">写作批改</span>
                  <span className="quick-desc">英文批改、翻译与润色</span>
                </span>
                <ArrowRight size={17} className="quick-arrow" aria-hidden="true" />
              </button>
            </div>
          </section>

          {hasAnyData && (
            <>
              <section className="data-strip" aria-label="学习数据">
                <div className="data-item">
                  <span className="data-icon tone-amber">
                    <Flame size={17} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="data-label">连续学习</div>
                    <div className="data-value">{data.streak} 天</div>
                  </div>
                </div>
                <div className="data-item">
                  <span className="data-icon tone-green">
                    <BookOpen size={17} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="data-label">待复习单词</div>
                    <div className="data-value">{data.dueWords}</div>
                    <div className="data-sub">总词库 {data.totalWords} 词</div>
                  </div>
                </div>
                <div className="data-item">
                  <span className="data-icon tone-slate">
                    <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="data-label">口语练习</div>
                    <div className="data-value">{data.totalChatMessages}</div>
                    <div className="data-sub">{data.sessionCount} 次对话</div>
                  </div>
                </div>
                <div className="data-item">
                  <span className="data-icon tone-sand">
                    <Sparkles size={17} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="data-label">已掌握词汇</div>
                    <div className="data-value">{data.masteredWords}</div>
                    <div className="data-sub">累计复习 {data.totalReviews} 次</div>
                  </div>
                </div>
              </section>

              <section className="dashboard-bottom">
                <div className="surface recent-card">
                  <div className="card-head">
                    <h2>最近练习</h2>
                    <button
                      className="text-btn"
                      onClick={() => onNavigate('review', { reviewTab: 'history' })}
                    >
                      全部记录 <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                  {recentSessions.length === 0 ? (
                    <div className="inline-empty">
                      <span className="empty-icon small">
                        <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <div className="inline-empty-body">
                        <strong>还没有练习记录</strong>
                        <span>选一个场景，和 AI 用英语聊两句吧。</span>
                      </div>
                      <button className="btn ghost small" onClick={() => onNavigate('roleplay')}>
                        去口语对练
                      </button>
                    </div>
                  ) : (
                    <ul className="recent-list">
                      {recentSessions.map((s) => (
                        <li key={s.id}>
                          <button
                            className="recent-item"
                            onClick={() => onNavigate('history', { historySessionId: s.id })}
                          >
                            <span className="icon-tile small">
                              <ScenarioIcon scenarioId={s.scenarioId} size={17} />
                            </span>
                            <span className="recent-body">
                              <span className="recent-title">
                                {s.scenarioTitle}
                                <span className="recent-level">{s.level}</span>
                              </span>
                              <span className="recent-sub">
                                {s.summary?.overview ?? '尚未复盘'} · {formatTime(s.createdAt)}
                              </span>
                            </span>
                            <ArrowRight size={16} className="recent-arrow" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="surface quota-card">
                  <div className="card-head">
                    <h2>Go 额度使用</h2>
                    <span className="quota-model">{status.model}</span>
                  </div>
                  {!status.keyConfigured ? (
                    <p className="quota-empty">
                      配置 API Key 后可以在这里看到 Go 额度消耗。
                      <button className="text-btn" onClick={() => onNavigate('settings')}>
                        去设置
                      </button>
                    </p>
                  ) : usage?.ok && usage.usage ? (
                    <div className="quota-list">
                      <UsageRow label="5 小时窗口" meter={usage.usage.rolling} />
                      <UsageRow label="本周额度" meter={usage.usage.weekly} />
                      <UsageRow label="本月额度" meter={usage.usage.monthly} />
                      <p className="quota-note">额度按模型价格折算消耗，用经济模型会走得慢一些。</p>
                    </div>
                  ) : (
                    <p className="quota-empty">{usage?.error ?? '正在获取额度信息…'}</p>
                  )}
                </div>
              </section>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
