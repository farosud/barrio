/**
 * The welcome screen's background: the mockup 01 "warm city light" scene as
 * pure CSS (no photo yet - the spec says gradients until there is real
 * photography with consent): a violet-to-black wash, orange glows, bokeh
 * dots and three blurred silhouettes, fading to the page black at the bottom
 * so the headline and buttons stay readable.
 */
const GLOWS = [
  { left: "2%", top: "3%", size: 172, color: "#ff8a3d" },
  { left: "0%", top: "55%", size: 237, color: "#ffb35c" },
  { left: "44%", top: "52%", size: 223, color: "#7a2e8c" },
  { left: "34%", top: "20%", size: 152, color: "#ff8a3d" },
  { left: "48%", top: "-1%", size: 254, color: "#ffb35c" },
];

const BOKEH = [
  { left: "51%", top: "27%", size: 6, opacity: 0.56 },
  { left: "35%", top: "45%", size: 13, opacity: 0.52 },
  { left: "13%", top: "20%", size: 6, opacity: 0.26 },
  { left: "85%", top: "34%", size: 6, opacity: 0.67 },
  { left: "50%", top: "43%", size: 12, opacity: 0.69 },
  { left: "95%", top: "3%", size: 22, opacity: 0.35 },
  { left: "57%", top: "31%", size: 13, opacity: 0.41 },
  { left: "88%", top: "14%", size: 20, opacity: 0.68 },
  { left: "76%", top: "55%", size: 21, opacity: 0.63 },
];

const FIGURES = [
  { left: "6%", top: "40%", width: 115, head: 48 },
  { left: "34%", top: "39%", width: 101, head: 42 },
  { left: "62%", top: "37%", width: 128, head: 52 },
];

export function WelcomeScene() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-[radial-gradient(120%_80%_at_30%_20%,#7a2e8c_0%,#1b1530_60%,#0d0d0f_100%)]"
    >
      {GLOWS.map((glow, index) => (
        <div
          key={index}
          className="absolute rounded-full opacity-55 blur-[40px]"
          style={{ left: glow.left, top: glow.top, width: glow.size, height: glow.size, background: glow.color }}
        />
      ))}
      {BOKEH.map((dot, index) => (
        <div
          key={index}
          className="absolute rounded-full bg-[#ffb35c] blur-[2px]"
          style={{ left: dot.left, top: dot.top, width: dot.size, height: dot.size, opacity: dot.opacity }}
        />
      ))}
      {FIGURES.map((figure, index) => (
        <div key={index} className="absolute blur-[1.5px]" style={{ left: figure.left, top: figure.top, width: figure.width }}>
          <div
            className="mx-auto rounded-full bg-[linear-gradient(160deg,rgba(255,138,61,0.67),#2a1a22_70%)]"
            style={{ width: figure.head, height: figure.head }}
          />
          <div className="mt-1.5 h-[600px] rounded-[48%_48%_10%_10%] bg-[linear-gradient(170deg,#2a1a22,#120c12_60%)]" style={{ width: figure.width }} />
        </div>
      ))}
      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-b from-transparent via-bg-base/80 to-bg-base" />
    </div>
  );
}
