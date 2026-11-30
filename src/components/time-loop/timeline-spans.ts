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
      return context.store.get().spans.find((item) => item.id === id);
    }

    return {
      spans,
      moveSpan: (id: string, deltaMs: number) => {
        if (typeof deltaMs !== "number" || !Number.isFinite(deltaMs)) {
          return false;
        }
        const current = findSpan(id);
        if (!current) return false;
        const next = shiftSpanBounds(current, deltaMs);
        if (next.start === current.start) return false;
        return spans.update(id, next);
      },
      resizeSpan: (id: string, deltaEndMs: number) => {
        if (typeof deltaEndMs !== "number" || !Number.isFinite(deltaEndMs)) {
          return false;
        }
        const current = findSpan(id);
        if (!current) return false;
        const next = resizeSpanBounds(current, deltaEndMs);
        if (next.end === current.end) return false;
        return spans.update(id, { end: next.end });
      },
      removeSpan: (id: string) => {
        if (typeof id !== "string") return false;
        return spans.remove(id);
      },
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
