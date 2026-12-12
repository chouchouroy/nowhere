export type SceneMode = "dialogue" | "explore" | "focus" | "cinematic" | "photo" | "ending";

export type SceneStageProps = {
  mode: SceneMode;
  sceneId: string;
  children?: unknown;
};

export type DialoguePage = {
  speaker?: string;
  text: string;
  kind: "dialogue" | "narration" | "inner";
};

export type PhotoSlotViewProps = {
  photoUrl?: string | null;
  derivative?: string;
  alt?: string;
  unfiltered?: boolean;
};

export type HintLayerProps = {
  visible: boolean;
  reducedMotion?: boolean;
};

export type EndingMarkProps = {
  photoUrl?: string | null;
};
