import {
  evaluateLayerAt,
  type LayerShape,
  type MotionLayer,
} from "@/lib/motion-editor/motion";

interface MotionStageProps {
  layers: MotionLayer[];
  timeMs: number;
  hasOnionSkin: boolean;
  viewBox: string;
}

function renderSvgShape(shape: LayerShape, color: string) {
  switch (shape) {
    case "ring":
      return (
        <g>
          <circle
            cx={0}
            cy={0}
            r={84}
            fill="none"
            stroke={color}
            strokeWidth={5}
            strokeDasharray="18 10"
          />
          <circle cx={84} cy={0} r={9} fill={color} />
        </g>
      );
    case "prism":
      return (
        <polygon
          points="0,-52 48,36 -48,36"
          fill={color}
          fillOpacity={0.82}
          stroke="#f2f0f5"
          strokeWidth={2}
        />
      );
    case "wave":
      return (
        <path
          d="M -180 65 Q -90 15 0 65 T 180 65"
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
        />
      );
    case "starburst":
      return (
        <polygon
          points="0,-46 12,-14 46,-14 18,6 28,40 0,20 -28,40 -18,6 -46,-14 -12,-14"
          fill={color}
          fillOpacity={0.85}
        />
      );
    case "beacon":
      return (
        <g>
          <circle cx={0} cy={0} r={22} fill={color} />
          <circle
            cx={0}
            cy={0}
            r={48}
            fill="none"
            stroke={color}
            strokeWidth={3}
            opacity={0.5}
          />
        </g>
      );
    case "halo":
      return (
        <ellipse
          cx={0}
          cy={0}
          rx={116}
          ry={34}
          fill="none"
          stroke={color}
          strokeWidth={4}
        />
      );
  }
}

export function MotionScene({
  layers,
  timeMs,
  hasOnionSkin,
}: Pick<MotionStageProps, "layers" | "timeMs" | "hasOnionSkin">) {
  return layers.map((layer) => {
    const current = evaluateLayerAt(layer, timeMs);
    const ghost = hasOnionSkin
      ? evaluateLayerAt(layer, Math.max(0, timeMs - 240))
      : null;
    return (
      <g key={layer.value}>
        {ghost && (
          <g
            transform={`translate(${320 + ghost.translateX}, 180) rotate(${ghost.rotateDeg}) scale(${ghost.scale})`}
            opacity={ghost.opacity * 0.24}
          >
            {renderSvgShape(layer.shape, layer.color)}
          </g>
        )}
        <g
          transform={`translate(${320 + current.translateX}, 180) rotate(${current.rotateDeg}) scale(${current.scale})`}
          opacity={current.opacity}
        >
          {renderSvgShape(layer.shape, layer.color)}
        </g>
      </g>
    );
  });
}

export function MotionStage({
  layers,
  timeMs,
  hasOnionSkin,
  viewBox,
}: MotionStageProps) {
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-control border border-border bg-background">
      <svg
        role="img"
        aria-label="Animated SVG composition"
        viewBox={viewBox}
        className="size-full max-h-full"
      >
        <rect width="640" height="360" fill="#120f1a" />
        <MotionScene
          layers={layers}
          timeMs={timeMs}
          hasOnionSkin={hasOnionSkin}
        />
      </svg>
      <span className="pointer-events-none absolute right-2.5 bottom-2 rounded-control bg-background/85 px-2.5 py-0.5 font-mono text-[10px] text-secondary-foreground">
        viewBox=&quot;{viewBox}&quot;
      </span>
    </div>
  );
}
