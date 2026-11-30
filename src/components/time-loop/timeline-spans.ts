import {
  type ChangeDetails,
  createChange,
  createSpans,
  definePrimitive,
  type SpansDraft,
  type SpansReason,
} from "@ui-sdk/core";

import {
  formatSpanWindow,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  SPAN_STEP_MS,
} from "@/lib/time-loop/levels";
import {
  type EditableSpanItem,
  resizeSpanBounds,
  shiftSpanBounds,
} from "@/lib/time-loop/spans";

interface TimelineSpansOptions {
  spans?: EditableSpanItem[];
  onSpansChange?: (
    spans: EditableSpanItem[],
    details: ChangeDetails<SpansReason>,
  ) => void;
  duration?: number;
  step?: number;
  minSize?: number;
}

interface TimelineSpansState {
  spans: EditableSpanItem[];
  draft: SpansDraft<EditableSpanItem> | null;
}

interface TimelineBarState {
  span: EditableSpanItem | undefined;
  isDragging: boolean;
  isResizing: boolean;
}

function spanName(span: EditableSpanItem) {
  return `${span.controlLabel} span at ${formatSpanWindow(span.start, span.end)}`;
}

export const timelineSpans = definePrimitive({
  name: "timeline-spans",
  options: {
    spans: "value",
    onSpansChange: "callback",
    duration: "number",
    step: "number",
    minSize: "number",
  },
  controlled: ["spans"],
  state: (options: TimelineSpansOptions): TimelineSpansState => ({
    spans: options.spans ?? [],
    draft: null,
  }),
  sync: (options) =>
    options.spans === undefined ? {} : { spans: options.spans },
  api: (context) => {
    const change = createChange(context);
    const spans = createSpans<TimelineSpansState, EditableSpanItem>(context, {
      key: "spans",
      draft: "draft",
      set: (value, details) => change("spans", value, details),
      axis: "x",
      min: () => 0,
      max: () => context.options().duration ?? LOOP_DURATION_MS,
      step: () => context.options().step ?? SPAN_STEP_MS,
      minSize: () => context.options().minSize ?? MIN_SPAN_MS,
      overlap: true,
      createAutoScroll: false,
      label: (span) =>
        `${span.controlLabel}, ${formatSpanWindow(span.start, span.end)}`,
    });

    if (typeof window !== "undefined") {
      window.addEventListener("blur", spans.cancel);
      context.onDestroy(() => window.removeEventListener("blur", spans.cancel));
    }

    function findSpan(id: unknown) {
      const all = context.store.get().spans;
      const span = all.find((item) => item.id === id);
      if (!span) {
        throw new Error(
          `No span "${String(id)}" in the ghost span editor. Spans: ${all.map((item) => item.id).join(", ")}.`,
        );
      }
      return span;
    }

    function toDelta(action: string, input: unknown) {
      if (typeof input !== "number" || !Number.isFinite(input)) {
        throw new Error(
          `${action} takes milliseconds as a number, like 400 or -400, not ${JSON.stringify(input) ?? "nothing"}.`,
        );
      }
      return input;
    }

    function update(span: EditableSpanItem, next: Partial<EditableSpanItem>) {
      if (!spans.update(span.id, next)) {
        throw new Error(`The ${spanName(span)} didn't change.`);
      }
    }

    return {
      spans,
      moveSpan: (id: string, deltaMs: number) => {
        const current = findSpan(id);
        const delta = toDelta("moveSpan", deltaMs);
        const next = shiftSpanBounds(current, delta);
        const moved = next.start - current.start;
        if (moved === 0) {
          throw new Error(
            delta > 0 && current.end >= LOOP_DURATION_MS
              ? `The ${spanName(current)} can't move later: it already ends with the loop.`
              : delta < 0 && current.start <= 0
                ? `The ${spanName(current)} can't move earlier: it already starts with the loop.`
                : `Spans move in steps of ${SPAN_STEP_MS} ms, so ${delta} ms leaves the ${spanName(current)} where it is.`,
          );
        }
        update(current, next);
        if (moved === delta) return true;
        return `Moved the ${spanName(current)} by ${moved} ms, not ${delta}: ${
          next.end >= LOOP_DURATION_MS || next.start <= 0
            ? `the loop is ${LOOP_DURATION_MS} ms long`
            : `spans move in steps of ${SPAN_STEP_MS} ms`
        }. It runs ${formatSpanWindow(next.start, next.end)} now.`;
      },
      resizeSpan: (id: string, deltaEndMs: number) => {
        const current = findSpan(id);
        const delta = toDelta("resizeSpan", deltaEndMs);
        const next = resizeSpanBounds(current, delta);
        const grown = next.end - current.end;
        if (grown === 0) {
          throw new Error(
            delta > 0 && current.end >= LOOP_DURATION_MS
              ? `The ${spanName(current)} can't get longer: it already ends with the loop.`
              : delta < 0 && current.end - current.start <= MIN_SPAN_MS
                ? `The ${spanName(current)} can't get shorter: ${MIN_SPAN_MS} ms is the shortest a span can be.`
                : `Spans change in steps of ${SPAN_STEP_MS} ms, so ${delta} ms leaves the ${spanName(current)} as it is.`,
          );
        }
        update(current, { end: next.end });
        if (grown === delta) return true;
        return `Changed the ${spanName(current)} by ${grown} ms, not ${delta}: ${
          next.end >= LOOP_DURATION_MS
            ? `the loop is ${LOOP_DURATION_MS} ms long`
            : next.end - next.start <= MIN_SPAN_MS
              ? `${MIN_SPAN_MS} ms is the shortest a span can be`
              : `spans change in steps of ${SPAN_STEP_MS} ms`
        }. It runs ${formatSpanWindow(next.start, next.end)} now.`;
      },
      removeSpan: (id: string) => spans.remove(findSpan(id).id),
      cancel: () => spans.cancel(),
    };
  },
  slots: (slot) => ({
    root: slot({}),
    track: slot<{ value: string }>({
      props: { value: "string" },
      bind: (el, { api, key }) => api.spans.bindTrack(el, key),
    }),
    bar: slot<{ value: string }, TimelineBarState>({
      props: { value: "string" },
      attrs: (state, { api, key }) => {
        const liveSpan = api.spans.spans(state).find((item) => item.id === key);
        return {
          ...api.spans.spanAttrs(state, key),
          style: liveSpan ? api.spans.spanStyle(liveSpan) : undefined,
        };
      },
      state: (state, { api, key }) => {
        const liveSpan = api.spans.spans(state).find((item) => item.id === key);
        const activeAction = api.spans.action(state, key);
        return {
          span: liveSpan,
          isDragging: activeAction === "move",
          isResizing: activeAction === "resize",
        };
      },
      bind: (el, { api, key }) => api.spans.bindSpan(el, key),
      on: {
        pointerdown: (event, { api, key }) => {
          event.stopPropagation();
          api.spans.spanPointerdown(event, key);
        },
        keydown: (event, { api, key }) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            return;
          }
          if (api.spans.keydown(event, key)) {
            event.stopPropagation();
          }
        },
      },
    }),
  }),
  agent: {
    actions: ["moveSpan", "resizeSpan", "removeSpan"],
    shown: (state) => state.spans.length > 0,
  },
});
