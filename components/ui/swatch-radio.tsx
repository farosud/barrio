import type { CSSProperties } from "react";

type SwatchRadioProps = {
  name: string;
  value: string;
  label: string;
  style: CSSProperties;
  defaultChecked?: boolean;
};

/** A color you tap (ring on the chosen one), instead of a swatch with a tiny radio under it. The radio fills the tile, invisible, so the whole 44px+ target works. */
export function SwatchRadio({ name, value, label, style, defaultChecked }: SwatchRadioProps) {
  return (
    <label className="group relative flex w-[58px] cursor-pointer flex-col items-center gap-1.5 text-caption text-text-tertiary has-[:checked]:text-text-primary">
      <span
        className="h-11 w-11 rounded-full ring-offset-2 ring-offset-bg-base transition-shadow group-has-[:checked]:ring-2 group-has-[:checked]:ring-white motion-reduce:transition-none"
        style={style}
      />
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        aria-label={label}
        className="peer absolute inset-x-0 top-0 h-11 w-full cursor-pointer appearance-none rounded-full opacity-0"
      />
      <span className="peer-checked:font-semibold">{label}</span>
    </label>
  );
}
