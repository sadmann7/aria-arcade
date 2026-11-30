"use client";

import * as React from "react";

interface StickToBottomOptions {
  resetKey: number;
  contentKey: string | number;
  threshold: number;
  onContentChange?: () => void;
  getStickTop?: (el: HTMLElement) => number;
}

function getScrollBottom(el: HTMLElement) {
  return el.scrollHeight - el.clientHeight;
}

export function useStickToBottom<T extends HTMLElement>({
  resetKey,
  contentKey,
  threshold,
  onContentChange,
  getStickTop = getScrollBottom,
}: StickToBottomOptions) {
  const ref = React.useRef<T | null>(null);
  const isStuckRef = React.useRef(true);
  const resetKeyRef = React.useRef(resetKey);
  const isAutoScrollingRef = React.useRef(false);
  const releaseFrameRef = React.useRef<number | null>(null);

  const scrollToBottom = () => {
    isAutoScrollingRef.current = true;
    const el = ref.current;
    if (el) el.scrollTop = getStickTop(el);
    if (releaseFrameRef.current !== null) {
      cancelAnimationFrame(releaseFrameRef.current);
    }
    releaseFrameRef.current = requestAnimationFrame(() => {
      releaseFrameRef.current = null;
      isAutoScrollingRef.current = false;
    });
  };

  const followContent = React.useEffectEvent(
    (nextResetKey: number, _contentKey: string | number) => {
      onContentChange?.();
      if (resetKeyRef.current !== nextResetKey) {
        resetKeyRef.current = nextResetKey;
        isStuckRef.current = true;
      }
      if (isStuckRef.current) scrollToBottom();
    },
  );

  React.useLayoutEffect(() => {
    followContent(resetKey, contentKey);
  }, [resetKey, contentKey]);

  React.useEffect(() => {
    return () => {
      if (releaseFrameRef.current !== null) {
        cancelAnimationFrame(releaseFrameRef.current);
        releaseFrameRef.current = null;
      }
    };
  }, []);

  const handleScroll = (event: React.UIEvent<T>) => {
    if (isAutoScrollingRef.current) return null;
    const el = event.currentTarget;
    const isNearBottom = getStickTop(el) - el.scrollTop <= threshold;
    isStuckRef.current = isNearBottom;
    return isNearBottom;
  };

  const stick = () => {
    isStuckRef.current = true;
  };

  const jumpToBottom = () => {
    isStuckRef.current = true;
    scrollToBottom();
  };

  return { ref, handleScroll, stick, jumpToBottom };
}
