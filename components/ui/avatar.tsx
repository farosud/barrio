/** Eight warm/cool gradients (design plan 3.1), picked by hashing a stable seed so a person or community always gets the same one. */
const GRADIENTS = [
  "from-[#34d399] to-[#047857]",
  "from-[#a78bfa] to-[#6d28d9]",
  "from-[#ff8a3d] to-[#c2410c]",
  "from-[#fbbf24] to-[#b45309]",
  "from-[#60a5fa] to-[#1d4ed8]",
  "from-[#f472b6] to-[#be185d]",
  "from-[#2dd4bf] to-[#0f766e]",
  "from-[#fb7185] to-[#be123c]",
];

export function gradientFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length];
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return letters.toUpperCase();
}

const SIZES = {
  40: "h-10 w-10 text-secondary",
  56: "h-14 w-14 text-[18px] rounded-[18px]",
  96: "h-24 w-24 text-[34px]",
};

type AvatarProps = {
  name: string;
  /** What decides the color. Defaults to the name. */
  seed?: string;
  size?: keyof typeof SIZES;
  /** "tile" is the 16px-rounded square used for communities and events; "round" is a person. */
  shape?: "round" | "tile";
  className?: string;
};

/** Gradient initials. Decorative: the name is always written next to it. */
export function Avatar({ name, seed, size = 40, shape = "round", className = "" }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br font-semibold text-white ${shape === "round" ? "rounded-full" : "rounded-2xl"} ${gradientFor(seed ?? name)} ${SIZES[size]} ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}
