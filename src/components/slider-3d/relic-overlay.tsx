import type { ProjectedRelic } from "@/lib/slider-3d/raycaster";

interface RelicOverlayProps {
  relics: ProjectedRelic[];
}

export function RelicOverlay({ relics }: RelicOverlayProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-control"
    >
      {relics.map((relic) =>
        relic.isVisible ? (
          <div
            key={relic.id}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${relic.screenXPercent}%`,
              width: `${relic.sizePercent * 0.65}%`,
              height: `${relic.sizePercent}%`,
            }}
          >
            <div className="grid h-full w-full place-items-center">
              <div className="aspect-square h-3/5 rotate-45 rounded-[2px] border border-amber-100 bg-amber-300/90 shadow-[0_0_24px_rgba(250,204,21,0.85)]" />
            </div>
          </div>
        ) : null,
      )}

      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative size-4">
          <span className="absolute top-1/2 left-0 h-px w-1.5 -translate-y-1/2 bg-foreground/65" />
          <span className="absolute top-1/2 right-0 h-px w-1.5 -translate-y-1/2 bg-foreground/65" />
          <span className="absolute top-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-foreground/65" />
          <span className="absolute bottom-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-foreground/65" />
        </div>
      </div>
    </div>
  );
}
