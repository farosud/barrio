type Tab = {
  key: string;
  label: string;
};

const TABS: Tab[] = [
  { key: "semana", label: "semana" },
  { key: "explorar", label: "explorar" },
  { key: "proponer", label: "proponer" },
  { key: "vos", label: "vos" },
];

type BottomTabBarProps = {
  active?: Tab["key"];
  className?: string;
};

export function BottomTabBar({ active = "semana", className = "" }: BottomTabBarProps) {
  return (
    <nav
      aria-label="navegación principal"
      className={`flex items-center justify-between border-t border-white/10 bg-bg-sheet px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${className}`}
    >
      {TABS.map((tab) => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            aria-current={isActive ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm ${
              isActive ? "text-highlight" : "text-text-muted"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
