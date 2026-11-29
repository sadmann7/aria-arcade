import type {
  CompiledShader,
  ShaderUniforms,
} from "@/lib/shader-studio/pipeline";

interface ShaderPreviewProps {
  compiled: CompiledShader;
  uniforms: ShaderUniforms;
}

function samplePosition(start: number, size: number) {
  return size >= 1 ? 0 : (start / (1 - size)) * 100;
}

export function ShaderPreview({ compiled, uniforms }: ShaderPreviewProps) {
  const { u0, u1, v0, v1 } = compiled.uv;
  const width = Math.max(0.01, u1 - u0);
  const height = Math.max(0.01, v1 - v0);

  return (
    <div className="relative min-h-[180px] flex-1 overflow-hidden rounded-card border border-border bg-background">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-no-repeat transition-[filter] duration-150"
        style={{
          backgroundImage: `url("${compiled.textureSrc}")`,
          backgroundSize: `${100 / width}% ${100 / height}%`,
          backgroundPosition: `${samplePosition(u0, width)}% ${samplePosition(v0, height)}%`,
          filter: compiled.filterCss,
        }}
      />
      {compiled.hasColorGrade && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-color"
          style={{
            backgroundImage: `linear-gradient(135deg, ${uniforms.primaryColor}, ${uniforms.accentColor})`,
            opacity: uniforms.intensity / 120,
          }}
        />
      )}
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
            className="rounded-control bg-background/85 px-2 py-0.5 font-mono text-[10px] text-accent"
          >
            {directive}
          </span>
        ))}
      </div>
    </div>
  );
}
