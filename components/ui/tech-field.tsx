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
 *
 * It answers the reader, too, without ever being in the way: the canvas
 * takes no pointer events, so the page underneath keeps every click. The
 * page's own events are listened to, passively, and passed on: where a fine
 * pointer is, or a finger while it touches the screen (the network gathers
 * round either), a click or a tap that lands on
 * the page rather than on a control (a wave goes out from it), and the
 * scroll. Pointer and scroll are passed on at most once a frame, whatever
 * rate the mouse reports at.
 */

/** Where a click is the page's business, not the field's. */
const CONTROLS =
  'a, button, input, select, textarea, label, summary, video, audio, [role="button"], [role="tab"], [role="link"], [role="slider"], [role="option"], [contenteditable=""], [contenteditable="true"], [tabindex]:not([tabindex="-1"]), .orbit';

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
    switch (event.type) {
      case "ready":
        ready = true;
        canvas.dataset.state = event.live ? "live" : "still";
        break;
      // Written on the canvas so the page, and its tests, can see the field answer.
      case "ripple":
        canvas.dataset.ripples = String(event.count);
        break;
      case "near":
        canvas.dataset.near = String(event.near);
        break;
      default:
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
     it is moving; a still frame does not follow the page. Both are held to
     one message a frame: the latest value wins. */
  let queued: Partial<Record<"scroll" | "pointer", FieldMessage>> = {};
  let flushFrame = 0;
  const flush = () => {
    flushFrame = 0;
    const { scroll, pointer } = queued;
    queued = {};
    if (scroll) {
      send(scroll);
      markHero();
    }
    if (pointer) {
      send(pointer);
      if (!fine && pointer.type === "pointer" && pointer.active) lightUnder(pointer.px, pointer.py);
    }
  };

  /* On a touch screen the field is held well back behind the text, so a
     network gathering at a third of its strength would barely be seen. Where
     the finger is, the stylesheet lets more of it through (field.css): it is
     under the reader's thumb, so it never sits behind what they are reading.
     One style write a frame while touching, none otherwise. */
  const lightUnder = (x = -1, y = -1) => {
    if (x < 0 || y < 0) return;
    canvas.style.setProperty("--fx", `${Math.round(x)}px`);
    canvas.style.setProperty("--fy", `${Math.round(y)}px`);
    if (canvas.dataset.touch !== "true") canvas.dataset.touch = "true";
  };

  /* While the hero still fills the screen, its right-hand side has no text on
     it, so the field there is shown at full strength (field.css). One layout
     read a frame while scrolling, and a write only when it changes. */
  const hero = document.getElementById("top");
  let lifted: boolean | null = null;
  const markHero = () => {
    const lift = isLive() && hero !== null && hero.getBoundingClientRect().bottom > window.innerHeight * 0.85;
    if (lift === lifted) return;
    lifted = lift;
    canvas.dataset.hero = String(lift);
  };
  markHero();
  const queue = (key: "scroll" | "pointer", msg: FieldMessage) => {
    queued[key] = msg;
    if (!flushFrame) flushFrame = window.requestAnimationFrame(flush);
  };

  const onScroll = () => {
    if (isLive()) queue("scroll", { type: "scroll", y: window.scrollY });
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    queue("pointer", {
      type: "pointer",
      x: (event.clientX / window.innerWidth) * 2 - 1,
      y: (event.clientY / window.innerHeight) * 2 - 1,
      active: true,
      px: event.clientX,
      py: event.clientY,
    });
  };
  const letGo = () => {
    delete queued.pointer;
    send({ type: "pointer", x: 0, y: 0, active: false });
    delete canvas.dataset.touch;
  };
  const onPointerOut = (event: PointerEvent) => {
    if (event.relatedTarget) return;
    letGo();
  };

  /* A finger has no hover, so the network gathers round it while it is on
     the glass. Touch events rather than pointer events: the browser cancels
     the pointer the moment the gesture becomes a scroll, and the scroll is
     most of the time a reader spends touching this page. Passive, so they
     never hold the scroll up; a second finger is a pinch, and lets go. */
  const onTouch = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch || event.touches.length > 1) return letGo();
    if (!isLive()) return;
    queue("pointer", {
      type: "pointer",
      x: 0,
      y: 0,
      active: true,
      px: touch.clientX,
      py: touch.clientY,
    });
  };
  const onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length === 0) letGo();
  };

  /* A wave from wherever the page is touched, unless it was a control: those
     clicks belong to the page. A mouse sends it on the press; a finger only on
     a tap, so starting a scroll never does. */
  const isControl = (target: EventTarget | null) =>
    target instanceof Element && target.closest(CONTROLS) !== null;
  const wave = (x: number, y: number) => {
    if (isLive()) send({ type: "ripple", x, y });
  };
  let press: { id: number; x: number; y: number; at: number } | null = null;
  const onDown = (event: PointerEvent) => {
    press = null;
    if (!event.isPrimary || event.button !== 0 || isControl(event.target)) return;
    if (event.pointerType === "mouse") wave(event.clientX, event.clientY);
    else press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
  };
  const onUp = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (moved < 12 && event.timeStamp - press.at < 600) wave(event.clientX, event.clientY);
    press = null;
  };
  const onCancel = () => {
    press = null;
  };
  const onVisibility = () => send({ type: "visible", visible: !document.hidden });
  const onMotion = () => {
    send({ type: "live", live: isLive() });
    if (isLive()) send({ type: "scroll", y: window.scrollY });
    markHero();
  };

  let resizeTimer = 0;
  let lastSize = `${initialView.width}x${initialView.height}@${initialView.dpr}`;
  const resize = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      /* The hero is measured again here, not only on a scroll. Its height is
         not final at the first frame: a font arrives, a reveal finishes, an
         image lands. A reader who opens a wide page and reads the hero
         without scrolling would otherwise keep the held-back field that the
         first measurement happened to see. */
      markHero();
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
  } else {
    document.addEventListener("touchstart", onTouch, { passive: true });
    document.addEventListener("touchmove", onTouch, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchEnd, { passive: true });
  }
  document.addEventListener("pointerdown", onDown, { passive: true });
  document.addEventListener("pointerup", onUp, { passive: true });
  document.addEventListener("pointercancel", onCancel, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  reduce.addEventListener("change", onMotion);
  resize.observe(canvas);
  /* So a hero that grows after the first frame is noticed. */
  if (hero) resize.observe(hero);

  function teardown() {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointermove", onPointer);
    document.removeEventListener("pointerout", onPointerOut);
    document.removeEventListener("touchstart", onTouch);
    document.removeEventListener("touchmove", onTouch);
    document.removeEventListener("touchend", onTouchEnd);
    document.removeEventListener("touchcancel", onTouchEnd);
    document.removeEventListener("pointerdown", onDown);
    delete canvas.dataset.touch;
    document.removeEventListener("pointerup", onUp);
    document.removeEventListener("pointercancel", onCancel);
    if (flushFrame) window.cancelAnimationFrame(flushFrame);
    flushFrame = 0;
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
