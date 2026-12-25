import { LoopMark } from './Brand';

export function LoopProgress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const radius = 78;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="loop-progress"
      role="img"
      aria-label={`今日已完成 ${value} / ${max} 次练习，达成 ${Math.round(pct)}%`}
    >
      <svg className="loop-progress-ring" viewBox="0 0 200 200" aria-hidden="true">
        <circle className="loop-progress-track" cx="100" cy="100" r={radius} />
        <circle
          className="loop-progress-value"
          cx="100"
          cy="100"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className="loop-progress-center">
        <LoopMark size={40} strokeWidth={2.2} className="loop-progress-mark" />
        <div className="loop-progress-number">
          {value}
          <span> / {max}</span>
        </div>
        <div className="loop-progress-label">今日练习</div>
      </div>
    </div>
  );
}
