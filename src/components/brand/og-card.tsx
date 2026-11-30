import { type Direction, type Tone, toneStyles } from "./directions";

const lockupSize: Record<string, string> = {
  tittle: "text-[120px]",
  cart: "text-[72px]",
  bitmap: "text-[84px]",
  label: "text-[84px]",
};

export function OgCard({
  direction,
  tone,
}: {
  direction: Direction;
  tone: Tone;
}) {
  const { Lockup } = direction;
  return (
    <div
      style={toneStyles[tone]}
      className="relative flex h-[630px] w-[1200px] shrink-0 flex-col justify-between overflow-hidden bg-background p-[80px] text-foreground"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(var(--color-border) 1px, transparent 1px), linear-gradient(90deg, var(--color-border) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          maskImage: "linear-gradient(115deg, transparent 45%, black 100%)",
        }}
      />
      <Lockup className={`relative self-start ${lockupSize[direction.id]}`} />
      <div className="relative flex flex-col gap-6">
        <p className="font-display text-[64px] leading-[68px] tracking-[-0.04em]">
          Interfaces you can <span className="text-primary">play with</span>
        </p>
        <div className="flex items-center justify-between font-mono text-[22px] leading-7 tracking-[0.12em] uppercase">
          <span className="text-muted-foreground">
            Browser tools · Agent demos · Toys
          </span>
          <span className="text-primary">ui-arcade.com</span>
        </div>
      </div>
    </div>
  );
}

export function ReadmeLogo({
  direction,
  tone,
}: {
  direction: Direction;
  tone: Tone;
}) {
  const { Lockup } = direction;
  return (
    <div
      style={toneStyles[tone]}
      className="flex h-[512px] w-[1040px] flex-col items-center justify-center gap-10 bg-background text-foreground"
    >
      <Lockup className="text-[84px]" />
      <p className="font-mono text-[22px] leading-7 tracking-[0.24em] text-primary uppercase">
        Interfaces you can play with
      </p>
    </div>
  );
}
