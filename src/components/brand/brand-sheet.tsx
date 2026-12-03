import type { ReactNode } from "react";

import { notFound } from "next/navigation";

import {
  type Direction,
  directions,
  type Tone,
  toneStyles,
} from "./directions";
import { OgCard, ReadmeLogo } from "./og-card";

const tones: Tone[] = ["light", "dark"];

const defaultFrameSize = 32;
const minFrameSize = 16;
const maxFrameSize = 1024;

function frameSize(size: string | undefined) {
  if (!size || !/^\d+$/.test(size)) return defaultFrameSize;
  return Math.min(Math.max(Number(size), minFrameSize), maxFrameSize);
}

function Caption({ label, meta }: { label: string; meta?: string }) {
  return (
    <p className="flex items-baseline justify-between gap-4 font-mono text-xs leading-4 tracking-[0.08em] text-muted-foreground uppercase">
      <span>{label}</span>
      {meta ? (
        <span className="text-faint-foreground normal-case">{meta}</span>
      ) : null}
    </p>
  );
}

function HeaderMock({
  direction,
  tone,
  compact,
}: {
  direction: Direction;
  tone: Tone;
  compact?: boolean;
}) {
  const { Lockup } = direction;
  return (
    <div
      style={toneStyles[tone]}
      className={`bg-background text-foreground ${compact ? "w-[390px] px-4 pt-6" : "w-full px-8 pt-8"}`}
    >
      <div className="flex items-center justify-between gap-6 border-b border-border pb-5">
        <Lockup
          className={compact ? direction.headerCompact : direction.header}
        />
        <span className="font-ui text-sm leading-[18px] font-medium text-secondary-foreground">
          GitHub
        </span>
      </div>
      <p className="pt-8 pb-6 font-display text-[28px] leading-8 tracking-[-0.04em]">
        Interfaces you can <span className="text-primary">play with</span>
      </p>
    </div>
  );
}

function TabMock({
  direction,
  chrome,
}: {
  direction: Direction;
  chrome: Tone;
}) {
  const { Icon } = direction;
  const isDark = chrome === "dark";
  return (
    <div
      className={`flex h-11 items-end gap-2 px-2 ${isDark ? "bg-[#202124]" : "bg-[#dfe3e8]"}`}
    >
      {tones.map((tone) => (
        <div
          key={tone}
          style={toneStyles[tone]}
          className={`flex h-9 w-[168px] items-center gap-2 rounded-t-lg px-3 font-[system-ui] text-xs ${isDark ? "bg-[#35363a] text-[#e8eaed]" : "bg-white text-[#202124]"}`}
        >
          <Icon tile={direction.favTile} className="size-4 shrink-0" />
          <span className="truncate">UI Arcade</span>
        </div>
      ))}
    </div>
  );
}

function Scaled({
  width,
  height,
  scale,
  children,
}: {
  width: number;
  height: number;
  scale: number;
  children: ReactNode;
}) {
  return (
    <div
      className="overflow-hidden border border-border"
      style={{ width: width * scale, height: height * scale }}
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>
        {children}
      </div>
    </div>
  );
}

export function Frame({ frame }: { frame: string }) {
  const [kind, id, tone, size] = frame.split("-");
  const direction = directions.find((item) => item.id === id);
  if (!direction || (tone !== "light" && tone !== "dark")) notFound();
  const { Icon } = direction;
  if (kind === "og") return <OgCard direction={direction} tone={tone} />;
  if (kind === "logo") return <ReadmeLogo direction={direction} tone={tone} />;
  const pixels = frameSize(size);
  return (
    <div style={{ ...toneStyles[tone], width: pixels, height: pixels }}>
      <Icon
        tile={kind === "app" || direction.favTile}
        isApp={kind === "app"}
        className="block size-full"
      />
    </div>
  );
}

export function BrandSheet() {
  return (
    <div className="flex w-max min-w-full flex-col gap-16 p-12">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
          Brand · four directions
        </p>
        <h1 className="font-display text-[44px] leading-[48px] tracking-[-0.04em]">
          UI Arcade marks, side by side
        </h1>
      </header>

      <section className="grid grid-cols-[repeat(4,400px)] gap-x-10 gap-y-10">
        {directions.map((direction) => {
          const { Icon } = direction;
          return (
            <article key={direction.id} className="flex flex-col gap-8">
              <div className="flex h-[132px] flex-col gap-2">
                <h2 className="font-display text-[28px] leading-8 tracking-[-0.03em]">
                  {direction.name}
                </h2>
                <p className="font-ui text-sm leading-5 text-secondary-foreground">
                  {direction.pitch}
                </p>
              </div>

              {tones.map((tone) => (
                <div key={tone} className="flex flex-col gap-2">
                  <Caption label={`Header · ${tone}`} meta="390px" />
                  <div className="w-[400px] overflow-hidden border border-border">
                    <HeaderMock direction={direction} tone={tone} compact />
                  </div>
                </div>
              ))}

              {tones.map((chrome) => (
                <div key={chrome} className="flex flex-col gap-2">
                  <Caption label={`Tab · ${chrome} browser`} meta="16px" />
                  <TabMock direction={direction} chrome={chrome} />
                </div>
              ))}

              <div className="flex flex-col gap-2">
                <Caption label="Favicon · App icon" meta="16 · 32 · 180" />
                <div className="flex items-end gap-6">
                  {tones.map((tone) => (
                    <div
                      key={tone}
                      style={toneStyles[tone]}
                      className="flex items-end gap-3"
                    >
                      <Icon tile={direction.favTile} className="size-4" />
                      <Icon tile={direction.favTile} className="size-8" />
                      <Icon
                        tile
                        isApp
                        className="size-[72px] overflow-hidden rounded-[16px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {tones.map((tone) => (
                <div key={tone} className="flex flex-col gap-2">
                  <Caption label={`Open Graph · ${tone}`} meta="1200×630" />
                  <Scaled width={1200} height={630} scale={400 / 1200}>
                    <OgCard direction={direction} tone={tone} />
                  </Scaled>
                </div>
              ))}
            </article>
          );
        })}
      </section>

      {tones.map((tone) => (
        <section key={tone} className="flex flex-col gap-6">
          <Caption label={`Desktop header · ${tone}`} meta="1152px" />
          <div className="flex flex-col gap-4">
            {directions.map((direction) => (
              <div
                key={direction.id}
                className="w-[1152px] overflow-hidden border border-border"
              >
                <HeaderMock direction={direction} tone={tone} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
