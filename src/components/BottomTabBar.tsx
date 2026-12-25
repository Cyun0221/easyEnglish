import { BookOpen, Home, NotebookPen, User } from 'lucide-react';

export type MobileTab = 'today' | 'practice' | 'review' | 'me';

const TABS: { id: MobileTab; label: string; icon: typeof Home }[] = [
  { id: 'today', label: '今天', icon: Home },
  { id: 'practice', label: '练习', icon: BookOpen },
  { id: 'review', label: '复盘', icon: NotebookPen },
  { id: 'me', label: '我的', icon: User },
];

export function BottomTabBar({
  active,
  onChange,
}: {
  active: MobileTab;
  onChange: (tab: MobileTab) => void;
}) {
  return (
    <nav className="bottom-tabbar" aria-label="底部导航">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            className={`bottom-tab ${isActive ? 'active' : ''}`}
            onClick={() => onChange(tab.id)}
            aria-current={isActive ? 'page' : undefined}
          >
            <span className="bottom-tab-icon">
              <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="bottom-tab-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
