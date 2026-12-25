import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  History,
  Home,
  MessageCircle,
  NotebookPen,
  PenLine,
  Settings as SettingsIcon,
  type LucideIcon,
} from 'lucide-react';
import { api } from './api';
import type { NavigateFn, NavigateOptions, Page, Settings, Status } from './types';
import { LoopMark } from './components/Brand';
import { BottomTabBar, type MobileTab } from './components/BottomTabBar';
import Dashboard from './pages/Dashboard';
import PracticeHub from './pages/PracticeHub';
import ReviewHub from './pages/ReviewHub';
import Vocab from './pages/Vocab';
import Roleplay from './pages/Roleplay';
import Writing from './pages/Writing';
import Mistakes from './pages/Mistakes';
import HistoryPage from './pages/History';
import Interview from './pages/Interview';
import SettingsPage from './pages/Settings';
import { stopSpeaking } from './lib/speech';

type NavItem = { id: Page; label: string; icon: LucideIcon; soon?: boolean };

const NAV_GROUPS: { label?: string; items: NavItem[] }[] = [
  {
    items: [{ id: 'dashboard', label: '首页', icon: Home }],
  },
  {
    label: '学习',
    items: [
      { id: 'vocab', label: '背单词', icon: BookOpen },
      { id: 'roleplay', label: '口语对练', icon: MessageCircle },
      { id: 'writing', label: '写作批改', icon: PenLine },
    ],
  },
  {
    label: '复盘',
    items: [
      { id: 'mistakes', label: '错题本', icon: NotebookPen },
      { id: 'history', label: '历史记录', icon: History },
    ],
  },
  {
    label: '即将推出',
    items: [{ id: 'interview', label: '面试陪练', icon: Briefcase, soon: true }],
  },
];

function tabForPage(page: Page): MobileTab {
  if (page === 'dashboard') return 'today';
  if (page === 'review' || page === 'mistakes' || page === 'history') return 'review';
  if (page === 'settings') return 'me';
  return 'practice';
}

function rootPageForTab(tab: MobileTab): Page {
  if (tab === 'today') return 'dashboard';
  if (tab === 'practice') return 'practice';
  if (tab === 'review') return 'review';
  return 'settings';
}

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [mounted, setMounted] = useState<Page[]>(['dashboard']);
  const [navStack, setNavStack] = useState<Page[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [bootError, setBootError] = useState('');
  const [booting, setBooting] = useState(true);

  const [vocabIntent, setVocabIntent] = useState<{ review: boolean; nonce: number }>({
    review: false,
    nonce: 0,
  });
  const [historyRequest, setHistoryRequest] = useState<{
    sessionId: number;
    nonce: number;
  } | null>(null);
  const [reviewIntent, setReviewIntent] = useState<{
    tab: 'mistakes' | 'history';
    nonce: number;
  } | null>(null);
  const [vocabFocus, setVocabFocus] = useState(false);
  const [reviewDetailOpen, setReviewDetailOpen] = useState(false);

  const scrollPositions = useRef<Record<string, number>>({});
  const pageRef = useRef<Page>(page);
  pageRef.current = page;

  const load = useCallback(async () => {
    setBooting(true);
    try {
      const data = await api<{ settings: Settings; status: Status }>('/settings');
      setSettings(data.settings);
      setStatus(data.status);
      setBootError('');
    } catch (err) {
      setBootError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const ensureMounted = (next: Page) => {
    setMounted((prev) => (prev.includes(next) ? prev : [...prev, next]));
  };

  const navigate: NavigateFn = (next: Page, options?: NavigateOptions) => {
    const current = pageRef.current;
    if (next === current) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    stopSpeaking();
    scrollPositions.current[current] = window.scrollY;
    ensureMounted(next);
    setNavStack((prev) => [...prev, current]);
    if (next === 'history') {
      setHistoryRequest(
        options?.historySessionId
          ? { sessionId: options.historySessionId, nonce: Date.now() }
          : null,
      );
    }
    if (next === 'vocab') {
      setVocabIntent({ review: Boolean(options?.review), nonce: Date.now() });
    }
    if (next === 'review' && options?.reviewTab) {
      setReviewIntent({ tab: options.reviewTab, nonce: Date.now() });
    }
    setPage(next);
  };

  const goBack = () => {
    if (navStack.length === 0) return;
    stopSpeaking();
    scrollPositions.current[pageRef.current] = window.scrollY;
    const source = navStack[navStack.length - 1];
    setNavStack((prev) => prev.slice(0, -1));
    ensureMounted(source);
    setPage(source);
  };

  const switchTab = (tab: MobileTab) => {
    const next = rootPageForTab(tab);
    const current = pageRef.current;
    stopSpeaking();
    if (current === next) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    scrollPositions.current[current] = window.scrollY;
    ensureMounted(next);
    setNavStack([]);
    setVocabFocus(false);
    setReviewDetailOpen(false);
    setPage(next);
  };

  useLayoutEffect(() => {
    const y = scrollPositions.current[page] ?? 0;
    window.scrollTo(0, y);
  }, [page]);

  if (booting) {
    return (
      <div className="splash">
        <div className="splash-mark">
          <LoopMark size={30} />
        </div>
        <div>LingoLoop 正在准备你的学习空间…</div>
      </div>
    );
  }

  if (bootError || !settings || !status) {
    return (
      <div className="splash">
        <div className="splash-mark">
          <LoopMark size={30} />
        </div>
        <div>{bootError || '加载失败'}</div>
        <button className="btn primary" onClick={() => void load()}>
          重试
        </button>
      </div>
    );
  }

  const hideTabBar =
    page === 'roleplay' ||
    page === 'writing' ||
    page === 'history' ||
    (page === 'vocab' && vocabFocus) ||
    (page === 'review' && reviewDetailOpen);
  const showTabBar = !hideTabBar;
  const activeTab = tabForPage(page);
  const backForSubpage =
    navStack.length > 0 ? () => goBack() : undefined;

  const renderPage = (id: Page) => {
    switch (id) {
      case 'dashboard':
        return (
          <Dashboard
            settings={settings}
            status={status}
            active={page === id}
            onNavigate={navigate}
          />
        );
      case 'practice':
        return (
          <PracticeHub
            status={status}
            active={page === id}
            onNavigate={navigate}
          />
        );
      case 'review':
        return (
          <ReviewHub
            active={page === id}
            onNavigate={navigate}
            onFocusChange={setReviewDetailOpen}
            speakOpts={{ rate: settings.voiceRate, voiceName: settings.voiceName }}
            intent={reviewIntent}
          />
        );
      case 'vocab':
        return (
          <Vocab
            settings={settings}
            status={status}
            active={page === id}
            intent={vocabIntent}
            onNavigate={navigate}
            onBack={backForSubpage}
            onFocusChange={setVocabFocus}
          />
        );
      case 'roleplay':
        return (
          <Roleplay
            settings={settings}
            status={status}
            active={page === id}
            onNavigate={navigate}
            onBack={backForSubpage}
          />
        );
      case 'writing':
        return (
          <Writing
            settings={settings}
            status={status}
            active={page === id}
            onNavigate={navigate}
            onBack={backForSubpage}
          />
        );
      case 'mistakes':
        return (
          <Mistakes
            onNavigate={navigate}
            active={page === id}
            speakOpts={{ rate: settings.voiceRate, voiceName: settings.voiceName }}
          />
        );
      case 'history':
        return (
          <HistoryPage
            onNavigate={navigate}
            active={page === id}
            openRequest={historyRequest}
            onBackFromDetail={goBack}
          />
        );
      case 'interview':
        return <Interview onNavigate={navigate} onBack={backForSubpage} />;
      case 'settings':
        return (
          <SettingsPage
            settings={settings}
            status={status}
            active={page === id}
            onSettingsChange={setSettings}
            onStatusChange={setStatus}
            onBack={backForSubpage}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="侧边导航">
        <div className="sidebar-head">
          <button className="brand" onClick={() => navigate('dashboard')}>
            <span className="brand-mark">
              <LoopMark size={22} strokeWidth={2.2} />
            </span>
            <span className="brand-text">
              <span className="brand-name">LingoLoop</span>
              <span className="brand-sub">私人英语学习教练</span>
            </span>
          </button>
        </div>

        <nav className="nav" aria-label="主导航">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label ?? 'home'}>
              {group.label && <div className="nav-group-label">{group.label}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${page === item.id ? 'active' : ''} ${
                      item.soon ? 'soon' : ''
                    }`}
                    onClick={() => navigate(item.id)}
                    aria-current={page === item.id ? 'page' : undefined}
                  >
                    <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                    <span className="nav-label">{item.label}</span>
                    {item.soon && <span className="nav-soon">SOON</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <button
            className={`nav-item sidebar-settings ${page === 'settings' ? 'active' : ''}`}
            onClick={() => navigate('settings')}
            aria-current={page === 'settings' ? 'page' : undefined}
          >
            <SettingsIcon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span className="nav-label">设置</span>
          </button>

          <button
            className={`api-status ${status.keyConfigured ? 'ok' : 'off'}`}
            onClick={() => navigate('settings')}
            title="查看 API 配置"
          >
            <span className="api-status-dot" aria-hidden="true" />
            <span className="api-status-body">
              <span className="api-status-title">
                {status.keyConfigured ? 'API 已连接' : 'API 未连接'}
              </span>
              <span className="api-status-sub">
                {status.keyConfigured ? status.model : '配置后启用 AI 功能'}
              </span>
            </span>
          </button>
          <p className="sidebar-note">学习记录保存在运行 LingoLoop 的电脑上。</p>
        </div>
      </aside>

      <div className="app-body">
        <main className={`main ${showTabBar ? 'has-tabbar' : ''}`}>
          {mounted.map((id) => (
            <div
              key={id}
              className="page-slot"
              style={{ display: page === id ? 'block' : 'none' }}
            >
              {renderPage(id)}
            </div>
          ))}
        </main>

        {showTabBar && <BottomTabBar active={activeTab} onChange={switchTab} />}
      </div>
    </div>
  );
}
