import {
  type ChangeDetails,
  createChange,
  createSpans,
  definePrimitive,
  type SpansDraft,
  type SpansReason,
} from "@ui-sdk/core";

import {
  type EditableSpanItem,
  formatSpanWindow,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  SPAN_STEP_MS,
} from "./engine";

export interface TimelineSpansOptions {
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

export interface TimelineBarState {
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
      const onBlur = () => spans.cancel();
      window.addEventListener("blur", onBlur);
      context.onDestroy(() => window.removeEventListener("blur", onBlur));
    }

    return {
      spans,
      moveSpan: (id: string, deltaMs: number) => {
        if (
          typeof id !== "string" ||
          typeof deltaMs !== "number" ||
          !Number.isFinite(deltaMs)
        ) {
          return false;
        }
        const current = context.store
          .get()
          .spans.find((item) => item.id === id);
        if (!current) return false;
        const max = context.options().duration ?? LOOP_DURATION_MS;
        const width = current.end - current.start;
        const nextStart = Math.max(
          0,
          Math.min(max - width, current.start + deltaMs),
        );
        if (nextStart === current.start) return false;
        return spans.update(id, {
          start: nextStart,
          end: nextStart + width,
        });
      },
      resizeSpan: (id: string, deltaEndMs: number) => {
        if (
          typeof id !== "string" ||
          typeof deltaEndMs !== "number" ||
          !Number.isFinite(deltaEndMs)
        ) {
          return false;
        }
        const current = context.store
          .get()
          .spans.find((item) => item.id === id);
        if (!current) return false;
        const max = context.options().duration ?? LOOP_DURATION_MS;
        const minSize = context.options().minSize ?? MIN_SPAN_MS;
        const minEnd = Math.min(max, current.start + minSize);
        const nextEnd = Math.max(
          minEnd,
          Math.min(max, current.end + deltaEndMs),
        );
        if (nextEnd === current.end) return false;
        return spans.update(id, { end: nextEnd });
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
