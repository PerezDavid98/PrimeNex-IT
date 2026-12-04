"use client";

import { useEffect, useRef, useState } from "react";
import type { FieldEvent, FieldMessage, FieldView } from "./tech-field-scene";

/**
 * The live technology field behind the whole page.
 *
 * A fixed canvas at z-index -1, so it costs no layout and can never shift
 * anything. It is in the server HTML from the first byte, transparent, and
 * only starts once the page has loaded and the browser has a moment to spare,
 * so neither the largest paint nor the main thread ever waits on it.
 *
 * Where the browser can, the canvas is handed to a Web Worker and every frame
 * is drawn there; the main thread only forwards scroll, pointer, size and
 * visibility. Where it cannot (an older Safari), the same scene runs on the
 * main thread instead, loaded on demand.
 *
 * Still, not running, for a reader who asked for reduced motion and for a
 * device too modest to carry it: one frame, drawn once.
 */

/** A canvas can be handed to a worker once. Fast Refresh in development
    re-runs the effect on the same element, which then needs replacing. */
const transferred = new WeakSet<HTMLCanvasElement>();

export function TechField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [generation, setGeneration] = useState(0);
  const mainThreadOnly = useRef(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (transferred.has(canvas)) {
      setGeneration((g) => g + 1);
      return;
    }

    let stop: (() => void) | null = null;
    let cancelled = false;
    let idle = 0;
    let timer = 0;

    const begin = () => {
      if (cancelled) return;
      stop = start(canvas, mainThreadOnly.current, () => {
        // The worker failed before its first frame: start again on a fresh
        // element, on the main thread.
        mainThreadOnly.current = true;
        setGeneration((g) => g + 1);
      });
    };

    const whenIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(begin, { timeout: 2500 });
      } else {
        timer = window.setTimeout(begin, 400);
      }
    };

    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", whenIdle);
      if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      if (timer) window.clearTimeout(timer);
      stop?.();
    };
  }, [generation]);

  return (
    <canvas
      key={generation}
      ref={ref}
      className="tech-field"
      aria-hidden="true"
      data-field="pending"
    />
  );
}

function start(
  canvas: HTMLCanvasElement,
  mainThreadOnly: boolean,
  onWorkerFailure: () => void,
): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = (nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
  const isLive = () => !reduce.matches && !weak;

  const view = (): FieldView => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    return { width, height, dpr: Math.min(window.devicePixelRatio || 1, width < 768 ? 1.25 : 1.5) };
  };

  let disposed = false;
  let ready = false;
  let send: (msg: FieldMessage) => void = () => {};
  let release: () => void = () => {};

  const onEvent = (event: FieldEvent) => {
    if (disposed) return;
    if (event.type === "ready") {
      ready = true;
      canvas.dataset.state = event.live ? "live" : "still";
    } else {
      fail();
    }
  };

  const initialView = view();
  const init = (target: HTMLCanvasElement | OffscreenCanvas): FieldMessage => ({
    type: "init",
    canvas: target,
    view: initialView,
    scroll: window.scrollY,
    live: isLive(),
    fine,
  });

  const useWorker =
    !mainThreadOnly &&
    typeof Worker === "function" &&
    typeof canvas.transferControlToOffscreen === "function";

  const runOnMainThread = () => {
    canvas.dataset.field = "main";
    let handle: ((msg: FieldMessage) => void) | null = null;
    import("./tech-field-scene").then(({ createFieldHost }) => {
      if (disposed) return;
      handle = createFieldHost(onEvent);
      handle(init(canvas));
      if (document.hidden) handle({ type: "visible", visible: false });
    });
    send = (msg) => handle?.(msg);
    release = () => handle?.({ type: "visible", visible: false });
  };

  if (useWorker) {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL("./tech-field.worker.ts", import.meta.url), { type: "module" });
    } catch {
      worker = null;
    }
    if (worker) {
      const offscreen = canvas.transferControlToOffscreen();
      transferred.add(canvas);
      canvas.dataset.field = "worker";
      worker.onmessage = (event: MessageEvent<FieldEvent>) => onEvent(event.data);
      worker.onerror = () => {
        if (!ready) fail();
      };
      worker.postMessage(init(offscreen), [offscreen]);
      if (document.hidden) worker.postMessage({ type: "visible", visible: false });
      const w = worker;
      send = (msg) => w.postMessage(msg);
      release = () => w.terminate();
    } else {
      runOnMainThread();
    }
  } else {
    runOnMainThread();
  }

  /* What the field needs to hear about. Scroll and pointer only matter while
     it is moving; a still frame does not follow the page. */
  const onScroll = () => {
    if (isLive()) send({ type: "scroll", y: window.scrollY });
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    send({
      type: "pointer",
      x: (event.clientX / window.innerWidth) * 2 - 1,
      y: (event.clientY / window.innerHeight) * 2 - 1,
      active: true,
    });
  };
  const onPointerOut = (event: PointerEvent) => {
    if (!event.relatedTarget) send({ type: "pointer", x: 0, y: 0, active: false });
  };
  const onVisibility = () => send({ type: "visible", visible: !document.hidden });
  const onMotion = () => {
    send({ type: "live", live: isLive() });
    if (isLive()) send({ type: "scroll", y: window.scrollY });
  };

  let resizeTimer = 0;
  let lastSize = `${initialView.width}x${initialView.height}@${initialView.dpr}`;
  const resize = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const next = view();
      const key = `${next.width}x${next.height}@${next.dpr}`;
      if (key === lastSize) return;
      lastSize = key;
      send({ type: "resize", view: next });
    }, 140);
  });

  window.addEventListener("scroll", onScroll, { passive: true });
  if (fine) {
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("pointerout", onPointerOut, { passive: true });
  }
  document.addEventListener("visibilitychange", onVisibility);
  reduce.addEventListener("change", onMotion);
  resize.observe(canvas);

  function teardown() {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointermove", onPointer);
    document.removeEventListener("pointerout", onPointerOut);
    document.removeEventListener("visibilitychange", onVisibility);
    reduce.removeEventListener("change", onMotion);
    resize.disconnect();
    window.clearTimeout(resizeTimer);
  }

  /* Only the worker path has somewhere to fall back to. If the main thread
     cannot draw either, the page simply goes without. */
  function fail() {
    if (disposed) return;
    disposed = true;
    teardown();
    release();
    if (canvas.dataset.field === "worker") onWorkerFailure();
  }

  return () => {
    if (disposed) return;
    disposed = true;
    teardown();
    release();
  };
}
