import {
  Briefcase,
  FileText,
  MessageCircle,
  PenLine,
  Sparkles,
  Target,
} from 'lucide-react';
import type { Page } from '../types';
import { PageHeader } from '../components/ui';

const FEATURES = [
  {
    icon: FileText,
    title: '简历 + JD 解析',
    desc: '粘贴简历和目标岗位 JD，自动提炼匹配点、风险点和可能被追问的项目细节。',
  },
  {
    icon: MessageCircle,
    title: '逐题追问模拟',
    desc: '一次只问一个问题，像真实面试官一样根据你的回答继续深挖，不会直接给答案。',
  },
  {
    icon: Target,
    title: 'STAR 结构化评分',
    desc: '从内容深度、STAR 结构、表达清晰度三个维度打分，并给出更好的回答示范。',
  },
  {
    icon: Sparkles,
    title: '英文面试模式',
    desc: '用英语回答、中文复盘，顺便把英语口语也练了——两个 bot 的杀手级组合。',
  },
];

export default function Interview({
  onNavigate,
  onBack,
}: {
  onNavigate: (page: Page) => void;
  onBack?: () => void;
}) {
  return (
    <div className="page">
      <PageHeader
        eyebrow="ROADMAP · 即将推出"
        title="面试陪练"
        desc="下一步要做的模块：简历和 JD 驱动的模拟面试、追问和复盘。"
        onBack={onBack}
      />

      <div className="surface interview-hero">
        <div className="interview-hero-icon">
          <Briefcase size={24} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <div>
          <h2>先把英语学习跑顺，面试模块会复用同一套底座</h2>
          <p>
            对话、语音、复盘、错题本和额度管理都已经就绪。面试模块会在此基础上增加简历解析、
            题库、追问策略和评分报告。
          </p>
        </div>
      </div>

      <div className="feature-grid">
        {FEATURES.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="surface feature-card">
              <div className="feature-icon">
                <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="surface interview-cta">
        <div>
          <h3>现在就可以先热身</h3>
          <p>口语对练里已经内置了「英文面试」场景，可以先从自我介绍和行为面试题开始练。</p>
        </div>
        <div className="interview-cta-actions">
          <button className="btn primary" onClick={() => onNavigate('roleplay')}>
            <MessageCircle size={16} aria-hidden="true" /> 去英文面试场景
          </button>
          <button className="btn ghost" onClick={() => onNavigate('writing')}>
            <PenLine size={16} aria-hidden="true" /> 先练自我介绍写作
          </button>
        </div>
      </div>
    </div>
  );
}
