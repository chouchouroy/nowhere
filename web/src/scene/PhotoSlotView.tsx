import { derivativeStyle, type Derivative } from "../photo-derive";
import type { PhotoSlotViewProps } from "./contracts";

export function PhotoSlotView({ photoUrl, derivative = "none", alt = "이야기에 연결한 사진", unfiltered = false }: PhotoSlotViewProps) {
  const kind = (unfiltered ? "none" : derivative) as Derivative;
  const view = derivativeStyle(kind);
  if (!photoUrl) {
    return <div className="sf-photo-empty" role="img" aria-label="아직 연결되지 않은 사진 자리" />;
  }
  return (
    <figure className={`sf-photo-slot sf-frame-${view.frame}`} data-derivative={kind} data-unfiltered={unfiltered || kind === "none" ? "true" : "false"}>
      <img src={photoUrl} alt={alt} draggable={false} style={{ filter: view.filter, objectFit: view.objectFit }} />
    </figure>
  );
}
