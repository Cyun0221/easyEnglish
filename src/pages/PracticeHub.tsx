import {
  ArrowRight,
  BookOpen,
  Briefcase,
  MessageCircle,
  PenLine,
  type LucideIcon,
} from 'lucide-react';
import type { NavigateFn, Status } from '../types';
import { ContextNotice, PageHeader } from '../components/ui';

const ENTRIES: {
  id: 'vocab' | 'roleplay' | 'writing';
  title: string;
  desc: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'vocab',
    title: '背单词',
    desc: '按主题积累 · 间隔复习',
    icon: BookOpen,
  },
  {
    id: 'roleplay',
    title: '口语对练',
    desc: '真实场景里开口说英语',
    icon: MessageCircle,
  },
  {
    id: 'writing',
    title: '写作批改',
    desc: '批改、翻译与润色',
    icon: PenLine,
  },
];

export default function PracticeHub({
  status,
  onNavigate,
}: {
  status: Status;
  active?: boolean;
  onNavigate: NavigateFn;
}) {
  return (
    <div className="page practice-hub">
      <PageHeader title="练习" desc="选择今天想练的内容。" />

      {!status.keyConfigured && (
        <ContextNotice actionLabel="去配置" onAction={() => onNavigate('settings')}>
          AI 功能需连接 OpenCode；已有的本地词汇复习仍可直接使用。
        </ContextNotice>
      )}

      <div className="hub-list">
        {ENTRIES.map((entry) => {
          const Icon = entry.icon;
          return (
            <button
              key={entry.id}
              className="hub-entry"
              onClick={() => onNavigate(entry.id)}
            >
              <span className="icon-tile">
                <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="hub-entry-body">
                <span className="hub-entry-title">{entry.title}</span>
                <span className="hub-entry-desc">{entry.desc}</span>
              </span>
              <ArrowRight size={17} className="hub-entry-arrow" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <section className="hub-soon" aria-label="即将推出">
        <div className="section-head">
          <h2>即将推出</h2>
        </div>
        <button className="hub-entry hub-entry-soon" onClick={() => onNavigate('interview')}>
          <span className="icon-tile neutral">
            <Briefcase size={19} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="hub-entry-body">
            <span className="hub-entry-title">面试陪练</span>
            <span className="hub-entry-desc">简历、追问与复盘 · 路线预览</span>
          </span>
          <span className="nav-soon hub-soon-tag">SOON</span>
        </button>
      </section>
    </div>
  );
}
