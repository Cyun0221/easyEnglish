export function LoopMark({
  size = 24,
  strokeWidth = 2.2,
  className,
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.625 * 100) / 100}
      viewBox="0 0 32 20"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M16 10C16 6.5 13.5 4 10.5 4C7 4 4 6.7 4 10C4 13.3 7 16 10.5 16C13.5 16 16 13.5 16 10C16 6.5 18.5 4 21.5 4C25 4 28 6.7 28 10C28 13.3 25 16 21.5 16C18.5 16 16 13.5 16 10Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
