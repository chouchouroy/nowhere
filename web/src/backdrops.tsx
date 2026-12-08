export function Backdrop({ mood, reduce }: { mood: string; reduce: boolean }) {
  return (
    <div className={`backdrop mood-${mood}`} data-reduce={reduce ? "1" : "0"} aria-hidden="true">
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="horizon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b140e" />
            <stop offset="0.55" stopColor="#0c0d11" />
            <stop offset="1" stopColor="#07080a" />
          </linearGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#horizon)" />
        {mood === "rain" && Array.from({ length: 18 }, (_, i) => (
          <line key={i} x1={40 + i * 68} y1={-40} x2={16 + i * 68} y2={840} className="rain" />
        ))}
        {mood === "library" && Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x={80 + i * 120} y="120" width="8" height="560" className="shelf" />
        ))}
        {mood === "warehouse" && Array.from({ length: 3 }, (_, i) => (
          <rect key={i} x="0" y={680 + i * 24} width="1200" height="3" className="shutter" />
        ))}
        {mood === "alley" && <rect x="860" y="220" width="70" height="110" className="window" />}
        {mood === "dawn" && <rect x="0" y="470" width="1200" height="2" className="horizon-line" />}
        {mood === "desk" && <ellipse cx="760" cy="620" rx="280" ry="40" className="lamp" />}
        {mood === "booth" && <circle cx="600" cy="430" r="70" className="mic" />}
        {mood === "corridor" && <polygon points="600,180 860,620 340,620" className="hall" />}
        {(mood === "classroom" || mood === "yard" || mood === "gym") && <rect x="0" y="720" width="1200" height="3" className="floor" />}
        {mood === "print" && <rect x="160" y="360" width="220" height="160" className="press" />}
        <path d="M980 560c28-70 70-70 92-12 16 36 6 78-22 100-36 8-78-18-70-88z" className="silhouette" />
      </svg>
    </div>
  );
}
