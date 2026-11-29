import type { CompiledShader, ShaderUniforms } from "./pipeline";

interface ShaderPreviewProps {
  src: string;
  compiled: CompiledShader;
  uniforms: ShaderUniforms;
}

export function ShaderPreview({ src, compiled, uniforms }: ShaderPreviewProps) {
  const scaleX = 1 / Math.max(0.15, compiled.uv.u1 - compiled.uv.u0);
  const scaleY = 1 / Math.max(0.15, compiled.uv.v1 - compiled.uv.v0);

  return (
    <div className="relative min-h-[180px] flex-1 overflow-hidden rounded-card border border-border bg-background">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-no-repeat transition-[filter,transform] duration-150"
        style={{
          backgroundImage: `url("${src}")`,
          backgroundPosition: `${compiled.uv.u0 * 100}% ${compiled.uv.v0 * 100}%`,
          transform: `scale(${scaleX.toFixed(2)}, ${scaleY.toFixed(2)})`,
          transformOrigin: "top left",
          filter: compiled.filterCss,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-color"
        style={{
          backgroundImage: `linear-gradient(135deg, ${uniforms.primaryColor}, ${uniforms.accentColor})`,
          opacity: uniforms.intensity / 120,
        }}
      />
      {compiled.hasChromatic && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40 mix-blend-screen"
          style={{
            boxShadow: `inset 8px 0 24px ${uniforms.primaryColor}, inset -8px 0 24px ${uniforms.accentColor}`,
          }}
        />
      )}
      {compiled.hasScanlines && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, #00000080 0px, #00000080 2px, transparent 2px, transparent 5px)",
          }}
        />
      )}
      {compiled.hasNoise && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage: "radial-gradient(#ffffff66 1px, transparent 0)",
            backgroundSize: "6px 6px",
          }}
        />
      )}
      {compiled.hasVignette && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle, transparent 42%, #0b0a0de6 100%)",
          }}
        />
      )}

      <div className="absolute right-2.5 bottom-2.5 flex flex-wrap gap-1.5">
        {compiled.activeDirectives.map((directive) => (
          <span
            key={directive}
            className="rounded-full bg-background/85 px-2 py-0.5 font-mono text-[10px] text-accent"
          >
            {directive}
          </span>
        ))}
      </div>
    </div>
  );
}
