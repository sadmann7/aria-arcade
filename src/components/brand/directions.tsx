import type { CSSProperties, ReactNode } from "react";

import { pixelWord } from "./pixels";

export type Tone = "dark" | "light";

export const toneStyles: Record<Tone, CSSProperties> = {
  dark: {},
  light: {
    "--color-background": "#f4eee2",
    "--color-foreground": "#17130f",
    "--color-card": "#ebe3d2",
    "--color-muted": "#e2d8c4",
    "--color-muted-foreground": "#6e6352",
    "--color-secondary-foreground": "#4a4033",
    "--color-faint-foreground": "#8a7f6c",
    "--color-border": "#17130f1f",
    "--color-primary": "#9a7433",
    "--color-primary-foreground": "#f4eee2",
    "--color-ring": "#7a5a22",
  } as CSSProperties,
};

interface LockupProps {
  className?: string;
}

interface IconProps {
  className?: string;
  tile?: boolean;
}

export interface Direction {
  id: string;
  name: string;
  pitch: string;
  header: string;
  headerCompact: string;
  favTile: boolean;
  Lockup: (props: LockupProps) => ReactNode;
  Icon: (props: IconProps) => ReactNode;
}

function Tile({ tile, children }: { tile?: boolean; children: ReactNode }) {
  return (
    <>
      {tile ? (
        <rect width="32" height="32" fill="var(--color-background)" />
      ) : null}
      {children}
    </>
  );
}

function TittleLockup({ className }: LockupProps) {
  return (
    <span
      className={`inline-flex items-baseline font-display leading-none tracking-[-0.05em] whitespace-nowrap text-foreground ${className ?? ""}`}
    >
      u
      <span className="relative">
        i
        <span className="absolute top-[0.03em] left-[0.03em] size-[0.22em] bg-primary" />
      </span>
      <span className="ml-[0.24em]">arcade</span>
    </span>
  );
}

function TittleIcon({ className, tile }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <Tile tile={tile}>
        <path
          d="M6 12v6.5a4.5 4.5 0 0 0 9 0V12m0 0v12M21 12v12"
          fill="none"
          stroke="var(--color-foreground)"
          strokeWidth="4"
        />
        <rect x="19" y="4" width="4" height="4" fill="var(--color-primary)" />
      </Tile>
    </svg>
  );
}

function CartGlyph({ className, tile }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <Tile tile={tile}>
        <path
          d={tile ? "M8 5h12l4 4v18H8z" : "M6 2h16l4 4v24H6z"}
          fill="var(--color-primary)"
        />
        {tile ? (
          <>
            <rect
              x="11"
              y="9"
              width="10"
              height="9"
              fill="var(--color-background)"
            />
            <path d="M14.5 11v5l4-2.5z" fill="var(--color-ring)" />
            <path
              d="M11 23h2v4h-2zM15 23h2v4h-2zM19 23h2v4h-2z"
              fill="var(--color-background)"
            />
          </>
        ) : (
          <>
            <rect
              x="10"
              y="6"
              width="12"
              height="12"
              fill="var(--color-background)"
            />
            <path d="M14 9v6l5-3z" fill="var(--color-ring)" />
            <path
              d="M10 24h2v6h-2zM15 24h2v6h-2zM20 24h2v6h-2z"
              fill="var(--color-background)"
            />
          </>
        )}
      </Tile>
    </svg>
  );
}

function CartLockup({ className }: LockupProps) {
  return (
    <span
      className={`inline-flex items-center gap-[0.45em] whitespace-nowrap ${className ?? ""}`}
    >
      <CartGlyph className="size-[1.5em] shrink-0" />
      <span className="font-mono text-[0.58em] leading-none font-medium tracking-[0.2em] text-muted-foreground uppercase">
        UI Arcade
      </span>
    </span>
  );
}

const pixelUi = pixelWord("UI");
const pixelArcade = pixelWord("ARCADE", pixelUi.width + 4);
const pixelA = pixelWord("A", 2, 2, 4);

function BitmapLockup({ className }: LockupProps) {
  const width = pixelArcade.width + pixelUi.width + 4;
  return (
    <svg
      role="img"
      aria-label="UI Arcade"
      viewBox={`0 0 ${width} 7`}
      className={`h-[1em] w-auto shrink-0 ${className ?? ""}`}
    >
      <path d={pixelUi.d} fill="var(--color-primary)" />
      <path d={pixelArcade.d} fill="var(--color-foreground)" />
    </svg>
  );
}

function BitmapIcon({ className, tile = true }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      {tile ? (
        <rect width="32" height="32" rx="4" fill="var(--color-background)" />
      ) : null}
      <path d={pixelA.d} fill="var(--color-primary)" />
    </svg>
  );
}

function LabelLockup({ className }: LockupProps) {
  return (
    <span
      className={`relative inline-flex h-[1.75em] items-center bg-primary pr-[0.8em] pb-[0.14em] pl-[0.5em] font-display leading-none tracking-[-0.03em] whitespace-nowrap text-primary-foreground ${className ?? ""}`}
      style={{
        clipPath:
          "polygon(0 0, calc(100% - 0.45em) 0, 100% 0.45em, 100% 100%, 0 100%)",
      }}
    >
      UI Arcade
      <span
        className="absolute inset-x-[0.5em] bottom-0 h-[0.2em]"
        style={{
          background:
            "repeating-linear-gradient(90deg, var(--color-background) 0 0.14em, transparent 0.14em 0.36em)",
        }}
      />
    </span>
  );
}

function LabelIcon({ className, tile }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <Tile tile={tile}>
        <path
          d={tile ? "M5 8h18l4 4v12H5z" : "M2 4h24l4 4v20H2z"}
          fill="var(--color-primary)"
        />
        {tile ? (
          <>
            <rect
              x="8"
              y="11"
              width="13"
              height="7"
              fill="var(--color-foreground)"
            />
            <path
              d="M8 21h2v3H8zM12 21h2v3h-2zM16 21h2v3h-2zM20 21h2v3h-2z"
              fill="var(--color-background)"
            />
          </>
        ) : (
          <>
            <rect
              x="6"
              y="8"
              width="18"
              height="10"
              fill="var(--color-foreground)"
            />
            <path
              d="M6 22h2v6H6zM10 22h2v6h-2zM14 22h2v6h-2zM18 22h2v6h-2zM22 22h2v6h-2z"
              fill="var(--color-background)"
            />
          </>
        )}
      </Tile>
    </svg>
  );
}

export const directions: Direction[] = [
  {
    id: "tittle",
    header: "text-[28px]",
    headerCompact: "text-[24px]",
    favTile: true,
    name: "Tittle",
    pitch:
      "One lowercase wordmark. The dot on the i is a gold pixel, the coin in the slot, so there is no separate icon to balance.",
    Lockup: TittleLockup,
    Icon: TittleIcon,
  },
  {
    id: "cart",
    header: "text-[20px]",
    headerCompact: "text-[18px]",
    favTile: false,
    name: "Cart",
    pitch:
      "The cartridge carries the brand on its own. Its window holds a play button, and the name sits beside it small and quiet, in mono caps.",
    Lockup: CartLockup,
    Icon: CartGlyph,
  },
  {
    id: "bitmap",
    header: "text-[21px]",
    headerCompact: "text-[14px]",
    favTile: true,
    name: "Bitmap",
    pitch:
      "A bitmap wordmark with the heavy verticals of an arcade high-score table. Every stroke lands on whole pixels, so it stays sharp from a 16px tab to the OG card.",
    Lockup: BitmapLockup,
    Icon: BitmapIcon,
  },
  {
    id: "label",
    header: "text-[17px]",
    headerCompact: "text-[15px]",
    favTile: false,
    name: "Label",
    pitch:
      "The name is printed on the cartridge itself: a gold body with a clipped corner and contacts along the bottom, so icon and text are one shape.",
    Lockup: LabelLockup,
    Icon: LabelIcon,
  },
];
