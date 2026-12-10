import { useState } from "react";
import { assetUrl, type Direction, type Role } from "./direction";

const profiles: Record<Role, string> = {
  clerk: "M76 339Q80 294 104 266Q119 255 145 243L149 223L155 218L155 203Q144 198 137 183Q127 186 123 157L120 149L117 137L115 121L121 117L119 107L130 98L132 91L150 84L165 81L181 84L197 93L204 106L213 117L212 139L216 149L226 163Q228 170 213 170L214 178L210 183L211 191Q211 200 194 202L192 224L201 232L223 241Q248 255 253 278L266 339Z",
  guest: "M82 334Q89 284 126 267L150 255L154 225Q129 208 127 173Q109 124 146 101Q184 82 206 110Q220 129 214 157L227 180L212 184Q209 211 187 226L193 250L228 263Q264 278 271 334Z",
  witness: "M75 334Q82 283 109 272L135 257Q124 233 122 196Q109 142 134 106Q157 72 193 96Q224 106 222 150Q232 192 217 224L223 258Q249 273 261 334Z",
  porter: "M54 334Q63 273 105 254L143 239L146 211Q124 193 126 153Q128 115 152 98Q186 72 212 109L223 129L237 144L213 151L221 175L210 179Q205 209 182 219L185 237L225 249Q270 262 280 334Z",
};

function Figure({ role, index }: { role: Role; index: number }) {
  return (
    <svg className={`figure figure-${role} figure-${index}`} viewBox="48 65 240 269" aria-hidden="true">
      <defs>
        <linearGradient id={`figure-fill-${index}`} x1="5%" y1="70%" x2="95%" y2="13%">
          <stop stopColor="#131b20" /><stop offset=".75" stopColor="#202a2d" /><stop offset="1" stopColor="#454e49" />
        </linearGradient>
      </defs>
      <path d={profiles[role]} fill={`url(#figure-fill-${index})`} />
      <path className="figure-seam" d={role === "clerk" ? "M147 243 L169 284 L188 260 L198 233 M163 139 Q149 131 147 144 L147 160 Q153 176 162 165" : "M140 253Q169 269 202 246 M108 277Q120 295 116 329"} />
    </svg>
  );
}

export function Projection({ direction, speaker, title = false }: { direction: Direction; speaker?: Role; title?: boolean }) {
  const [lastDecoded, setLastDecoded] = useState<Direction["asset"]>();
  const cast = direction.cast === "off" ? [] : direction.cast ?? (speaker ? [speaker] : []);
  const lighting = [direction.light, direction.season, direction.weather, direction.effect, direction.camera].filter(Boolean).join(" ");
  const key = [direction.asset, direction.tone, lighting, direction.cut].join("/");
  const parallel = direction.parallel && direction.parallel !== "off" ? direction.parallel : undefined;
  const framing = direction.framing;
  const marks = framing === "marks" || framing === "mark" || framing === "mark-high";
  const waiting = lastDecoded !== direction.asset;
  const previous = !parallel && waiting && direction.cut !== "black" && direction.cut !== "hard" ? lastDecoded : undefined;

  return (
    <div className={`projection ${title ? "projection-title" : ""}`} aria-hidden="true"
      data-asset={direction.asset} data-tone={direction.tone} data-camera={direction.camera}
      data-framing={framing} data-parallel={parallel}>
      {previous && <img className="plate" alt="" src={assetUrl(previous)} draggable={false} />}
      {parallel ? <div className="parallel-frame">
        <div className="parallel-half parallel-left">
          <img className="plate" alt="" src={assetUrl(direction.leftAsset ?? direction.asset)} draggable={false} />
        </div>
        <div className="parallel-half parallel-right">
          {parallel !== "waiting" && <img className="plate" alt="" src={assetUrl(direction.rightAsset ?? direction.asset)} draggable={false} />}
        </div>
        <div className="parallel-seam" />
      </div> : <div key={key} className={`exposure ${lighting} cut-${direction.cut ?? "dissolve"} ${waiting ? "exposure-waiting" : ""}`}>
        <img className="plate" src={assetUrl(direction.asset)} alt="" fetchPriority={title ? "high" : "auto"} draggable={false}
          onLoad={() => setLastDecoded(direction.asset)} />
        <div className="grade" />
        {direction.weather === "rain" && <div className="rain-fall" />}
        {direction.weather === "snow" && <div className="snow-fall" />}
        {direction.effect === "dust" && <div className="dust-drift" />}
        {direction.effect === "haze" && <div className="haze" />}
      </div>}
      {!parallel && cast.map((role, index) => <Figure key={`${role}-${index}`} role={role} index={index} />)}
      {marks && <div key={framing} className="pencil-marks">
        {Array.from({ length: framing === "marks" ? 5 : 1 }, (_, index) => <i key={index} />)}
      </div>}
      {framing === "paper" && <div className="paper-aperture" />}
      {(framing === "black" || framing === "eyes") && <div className="dark-frame" />}
      <div className="projection-edge" />
    </div>
  );
}
