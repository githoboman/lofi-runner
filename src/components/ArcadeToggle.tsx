interface ArcadeToggleProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  onLabel?: string;
  offLabel?: string;
  accent?: 'emerald' | 'sky';
}

export function ArcadeToggle({
  checked,
  onChange,
  ariaLabel,
  onLabel = 'On',
  offLabel = 'Off',
  accent = 'sky',
}: ArcadeToggleProps) {
  const trackBg = checked
    ? accent === 'emerald'
      ? 'bg-gradient-to-b from-emerald-400 to-emerald-600'
      : 'bg-gradient-to-b from-sky-300 to-sky-500'
    : 'bg-[#0b1325]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="group inline-flex items-center gap-2.5 cursor-pointer touch-manipulation shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
    >
      <span
        className={`text-xs font-bold tracking-tight min-w-[38px] text-right ${
          checked
            ? accent === 'emerald'
              ? 'text-emerald-300'
              : 'text-sky-300'
            : 'text-slate-400'
        }`}
      >
        {checked ? onLabel : offLabel}
      </span>
      <span
        className={`relative inline-flex h-7 w-13 items-center rounded-full border-2 border-[#040711] p-0.5 transition-colors duration-150 shadow-[inset_0_2px_3px_rgba(0,0,0,0.45),0_2px_0_#040711] ${trackBg}`}
      >
        <span
          className={`h-5 w-5 rounded-full border-2 border-[#040711] bg-gradient-to-b from-white to-slate-200 shadow-[inset_0_1px_0_#ffffff,0_1px_2px_rgba(0,0,0,0.5)] transition-transform duration-150 ease-out ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
