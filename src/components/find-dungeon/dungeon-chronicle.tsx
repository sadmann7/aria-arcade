export interface ChronicleEntry {
  id: number;
  tone: "neutral" | "gold" | "heal" | "danger";
  message: string;
}

interface DungeonChronicleProps {
  entries: ChronicleEntry[];
}

export function DungeonChronicle({ entries }: DungeonChronicleProps) {
  return (
    <section
      aria-label="Dungeon chronicle"
      className="silk-glass flex min-h-36 flex-1 flex-col gap-2 rounded-card p-3"
    >
      <div className="flex items-center justify-between border-b border-divider pb-2">
        <h2 className="font-display text-sm leading-5 text-foreground">
          Chronicle
        </h2>
        <span className="font-mono text-[11px] text-muted-foreground">
          {entries.length} events
        </span>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto font-mono text-[11px] leading-4">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={`rounded-control border px-2 py-1.5 ${
              entry.tone === "danger"
                ? "border-destructive/35 bg-destructive/10 text-destructive"
                : entry.tone === "gold"
                  ? "border-primary/35 bg-primary/10 text-primary"
                  : entry.tone === "heal"
                    ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300"
                    : "border-divider bg-background/50 text-secondary-foreground"
            }`}
          >
            {entry.message}
          </li>
        ))}
      </ol>
    </section>
  );
}
