'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { sampleAtlas } from '../../lib/atlas';
import { arrivedAt, bandCamera, depthFor, flingFrame, flingMinVelocity, scrollOptions } from '../../lib/tree-motion';
import { inkPath, nearness, screenDistance } from '../../lib/tree-look';
import type { Look } from '../../lib/tree-look';
import type { Depth, GenerationBand, ScrollMode } from '../../lib/tree-motion';
import { branchLabels, cardSize, familyLines, oakHome, oakPeople, scene } from '../../lib/oak-layout';
import type { Point } from '../../lib/oak-layout';
import styles from './real-oak.module.css';
import livingStyles from './living-tree.module.css';
import LivingScenery from './living-scenery';

type Camera = Point & { zoom: number };
export type Movement = { id: string } | { home: true } | { point: Point; zoom?: number } | { band: GenerationBand };
export type InviteMarker = { anchor: Point; position: Point; confirmedDirect: boolean; content: ReactNode };
/** What the surrounding UI needs to know about where the camera ended up. */
export type View = { zoom: number; centre: Point; nearest: string | null; depth: Depth };
/** One scroll notch has to clear this much wheel delta before it counts as a step. */
const stepThreshold = 46;
/** A swipe has to travel this far before it is a step rather than a wobble. */
const swipeThreshold = 56;
/** Stepped models treat vertical travel as page-through-time, not as panning. */
const stepped = (mode: ScrollMode) => mode === 'generations' || mode === 'thread';
const home: Camera = { ...oakHome, zoom: 1 };
const maxZoom = 1.8;
const { couples, branches } = familyLines(sampleAtlas.edges, oakPeople);
const xs = Object.values(oakPeople).map(({ x }) => x);
const ys = Object.values(oakPeople).map(({ y }) => y);
const extent = {
  left: Math.min(...xs) - cardSize.width / 2 - 36,
  right: Math.max(...xs) + cardSize.width / 2 + 36,
  top: Math.min(...ys, ...branchLabels.map(({ y }) => y)) - 56,
  bottom: Math.max(...ys) + cardSize.height / 2 + 55,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function fitZoom(element: HTMLElement) {
  return Math.min(element.clientWidth / (extent.right - extent.left), element.clientHeight / (extent.bottom - extent.top));
}

function bound(camera: Camera, width: number, height: number): Camera {
  const x = Math.min(scene.width / 2, width / (2 * camera.zoom));
  const y = Math.min(scene.height / 2, height / (2 * camera.zoom));
  return { ...camera, x: clamp(camera.x, x, scene.width - x), y: clamp(camera.y, y, scene.height - y) };
}

function zoomAt(camera: Camera, zoom: number, min: number, before: Point, after = before): Camera {
  const next = clamp(zoom, min, maxZoom);
  return { x: camera.x + before.x / camera.zoom - after.x / next,
    y: camera.y + before.y / camera.zoom - after.y / next, zoom: next };
}

function pair(points: Map<number, Point>) {
  const [a, b] = points.values();
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

export default function OakCanvas({ movement, renderPerson, onHome, living = false, marker, mode = 'free', look = 'paper', focus, ink, lineage, onStep, onView, onRest }: {
  movement: Movement | null;
  renderPerson: (id: string) => ReactNode;
  onHome: () => void;
  living?: boolean;
  marker?: InviteMarker;
  /** What a scroll gesture means. `free` is the original behaviour and stays the default. */
  mode?: ScrollMode;
  /** Visual treatment. Orthogonal to `mode`: any look has to work with any gesture model. */
  look?: Look;
  /** The person the visitor is with, which is what the spotlight and ink layer follow. */
  focus?: string;
  /** Ids in the order they were visited; the ink trail is drawn through them. */
  ink?: readonly string[];
  /** The actual line of kinship from the anchor person to whoever is in focus. */
  lineage?: readonly string[];
  /** Generations and thread modes turn a wheel notch into one step. */
  onStep?: (delta: number) => void;
  /** Reported only when something a listener can see actually changes, so a drag does not re-render the panel sixty times a second. */
  onView?: (view: View) => void;
  /** Inertia mode: the fling has come to rest, with whoever is under the centre. */
  onRest?: (nearest: string | null) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const cameraRef = useRef(home);
  const flight = useRef<number | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const moved = useRef(false);
  // Callbacks live in a ref so `commit` and the wheel listener keep a stable identity. Without
  // this, a parent re-render would re-run the mount effect and snap the camera back home.
  const hooks = useRef({ onStep, onView, onRest });
  const pending = useRef(0);
  // A swipe is the touch equivalent of a wheel notch, and it needs its own accumulator:
  // without it, generations and thread modes do nothing at all on a phone.
  const pull = useRef(0);
  const velocity = useRef({ x: 0, y: 0 });
  const stroke = useRef<{ point: Point; at: number } | null>(null);
  const drift = useRef<number | null>(null);
  const seen = useRef('');
  const [camera, setCamera] = useState(home);
  const [minZoom, setMinZoom] = useState(0.25);
  const [dragging, setDragging] = useState(false);
  const distance = camera.zoom <= Math.max(0.6, minZoom * 1.04) ? 'canopy' : camera.zoom > 1.1 ? 'near' : 'branch';
  // The hint under the canvas has to describe the gesture that actually works right now,
  // otherwise it teaches the visitor to drag when scrolling is what moves them.
  const model = scrollOptions.find((option) => option.id === mode) ?? scrollOptions[0];

  useEffect(() => {
    hooks.current = { onStep, onView, onRest };
  });

  // Switching models must tell the panel where the camera already is, not wait for the next
  // gesture: `commit` only reports on change, and a mode change does not move the camera.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    seen.current = '';
    const prior = cameraRef.current;
    const centre = { x: prior.x, y: prior.y };
    hooks.current.onView?.({ zoom: prior.zoom, centre, nearest: arrivedAt(centre), depth: depthFor(prior.zoom) });
  }, [mode]);

  const halt = useCallback(() => {
    if (drift.current !== null) cancelAnimationFrame(drift.current);
    drift.current = null;
    velocity.current = { x: 0, y: 0 };
    stroke.current = null;
  }, []);

  const commit = useCallback((next: Camera, element: HTMLElement) => {
    const bounded = bound(next, element.clientWidth, element.clientHeight);
    cameraRef.current = bounded;
    setCamera(bounded);
    const centre = { x: bounded.x, y: bounded.y };
    const nearest = arrivedAt(centre);
    const depth = depthFor(bounded.zoom);
    const key = `${nearest ?? '-'}|${depth.id}`;
    if (key !== seen.current) {
      seen.current = key;
      hooks.current.onView?.({ zoom: bounded.zoom, centre, nearest, depth });
    }
  }, []);

  const stop = useCallback(() => {
    if (flight.current !== null) cancelAnimationFrame(flight.current);
    flight.current = null;
    halt();
  }, [halt]);

  // A fling continues the gesture rather than animating to a destination, so it gets its own
  // frame loop and its own ref: `flight` is a glide that always terminates at a known camera.
  const coast = useCallback((element: HTMLElement) => {
    if (drift.current !== null) return;
    const frame = () => {
      const step = flingFrame(velocity.current);
      velocity.current = step.velocity;
      if (step.move.x || step.move.y) {
        const prior = cameraRef.current;
        commit({ ...prior, x: prior.x - step.move.x / prior.zoom, y: prior.y - step.move.y / prior.zoom }, element);
        drift.current = requestAnimationFrame(frame);
        return;
      }
      drift.current = null;
      hooks.current.onRest?.(arrivedAt({ x: cameraRef.current.x, y: cameraRef.current.y }));
    };
    drift.current = requestAnimationFrame(frame);
  }, [commit]);

  const glide = useCallback((destination: Camera, element: HTMLElement) => {
    stop();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit(destination, element);
      return;
    }
    const start = cameraRef.current;
    const target = bound(destination, element.clientWidth, element.clientHeight);
    const began = performance.now();
    function frame(now: number) {
      const progress = Math.min(1, (now - began) / 420);
      if (progress < 1) {
        const t = progress * progress * (3 - 2 * progress);
        commit({ x: start.x + (target.x - start.x) * t, y: start.y + (target.y - start.y) * t,
          zoom: start.zoom * (target.zoom / start.zoom) ** t }, element);
        flight.current = requestAnimationFrame(frame);
        return;
      }
      // Commit the destination itself, not the interpolation evaluated at t = 1.
      // `start + (target - start) * 1` is *not* `target` in floating point: the subtraction
      // rounds, so easing "back to me" left the camera a few thousandths of a pixel off, and
      // how far off depended on where the previous animation had got to. Two trips home were
      // therefore not guaranteed to end in the same place. The guarantee the panel makes to a
      // visitor — press this and you are exactly where you started — has to be exact.
      flight.current = null;
      commit(target, element);
    }
    flight.current = requestAnimationFrame(frame);
  }, [commit, stop]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    commit({ ...home, zoom: clamp(element.clientWidth / 415, 0.7, 1) }, element);
    const observer = new ResizeObserver(() => {
      stop();
      const minimum = fitZoom(element);
      setMinZoom(minimum);
      // Preserve the visible area when widening the window, but never zoom past the new fit level.
      commit({ ...cameraRef.current, zoom: Math.max(cameraRef.current.zoom, minimum) }, element);
    });
    observer.observe(element);
    return () => { stop(); observer.disconnect(); };
  }, [commit, stop]);

  // Separated from the mount effect on purpose: this one re-subscribes when the scroll model
  // changes, and the mount effect resets the camera. Combined, picking a mode would throw the
  // visitor back to the start of the tree.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    // An arrow, not a `function` declaration: TypeScript only keeps the null check above
    // for closures created after it, and a hoisted declaration is analysed as if it could
    // run before the guard.
    const wheel = (event: WheelEvent) => {
      const prior = cameraRef.current;
      const rect = element.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const point = { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
      const sideways = event.shiftKey && !event.deltaX;
      const dx = sideways ? event.deltaY : event.deltaX;
      const dy = sideways ? 0 : event.deltaY;

      if (stepped(mode)) {
        // One notch, one stop. A trackpad emits a stream of small deltas, so accumulate
        // until the gesture has clearly meant something, then fire exactly one step.
        event.preventDefault();
        pending.current += dy * unit;
        if (Math.abs(pending.current) < stepThreshold) return;
        const delta = pending.current > 0 ? 1 : -1;
        pending.current = 0;
        stop();
        hooks.current.onStep?.(delta);
        return;
      }

      if (mode === 'peel') {
        // Scroll travels inward instead of sideways: the gesture is the zoom.
        event.preventDefault();
        stop();
        commit(zoomAt(prior, prior.zoom * Math.exp(-dy * unit / 420), fitZoom(element), point), element);
        return;
      }

      const next = event.ctrlKey ? zoomAt(prior, prior.zoom * Math.exp(-event.deltaY * unit / 300), fitZoom(element), point)
        : { ...prior, x: prior.x + dx * unit / prior.zoom, y: prior.y + dy * unit / prior.zoom };
      const constrained = bound(next, element.clientWidth, element.clientHeight);
      if (constrained.x !== prior.x || constrained.y !== prior.y || constrained.zoom !== prior.zoom) {
        event.preventDefault();
        stop();
        commit(constrained, element);
      }
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => { element.removeEventListener('wheel', wheel); };
  }, [commit, stop, mode]);

  useEffect(() => {
    if (!movement) return;
    const element = viewport.current;
    if (!element) return;
    if ('home' in movement) {
      glide({ ...home, zoom: clamp(element.clientWidth / 415, 0.7, 1) }, element);
    } else if ('band' in movement) {
      // The panel decides which generation to show; the canvas frames it, because only it
      // knows the viewport width the stop's zoom depends on.
      glide(bandCamera(movement.band, element.clientWidth), element);
    } else {
      const explicit = 'point' in movement ? movement.zoom : undefined;
      const point = 'point' in movement ? movement.point : oakPeople[movement.id];
    // A movement for a person this layout does not place is ignored rather than centred on
    // undefined, which would silently destroy the camera position.
      if (point) glide({ ...point, zoom: explicit ?? Math.max(cameraRef.current.zoom, clamp(element.clientWidth / 415, 0.7, 1)) }, element);
    }
  }, [movement, glide]);

  // Every interaction below reads the live viewport. The ref is null before mount and after
  // unmount, and React can deliver a queued click or focus event in that window; asserting
  // through it would throw inside an event handler and take the page with it.
  function view() {
    return viewport.current;
  }

  function pan(dx: number, dy: number, animate = false) {
    const element = view();
    if (!element) return;
    const prior = cameraRef.current;
    const next = { ...prior, x: prior.x + dx / prior.zoom, y: prior.y + dy / prior.zoom };
    (animate ? glide : commit)(next, element);
  }

  function zoom(factor: number) {
    const element = view();
    if (!element) return;
    const prior = cameraRef.current;
    glide(zoomAt(prior, prior.zoom * factor, fitZoom(element), { x: 0, y: 0 }), element);
  }

  function overview() {
    const element = view();
    if (!element) return;
    glide({ x: (extent.left + extent.right) / 2, y: (extent.top + extent.bottom) / 2, zoom: fitZoom(element) }, element);
  }

  function keydown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const stepping = mode === 'generations' || mode === 'thread';
    switch (event.key) {
      case 'ArrowLeft': stop(); pan(-90, 0); break;
      case 'ArrowRight': stop(); pan(90, 0); break;
      // Up and down belong to the chosen model when it is a stepped one; otherwise they pan.
      case 'ArrowUp': if (stepping) { stop(); hooks.current.onStep?.(-1); } else if (mode === 'peel') { zoom(1.2); } else { stop(); pan(0, -90); } break;
      case 'ArrowDown': if (stepping) { stop(); hooks.current.onStep?.(1); } else if (mode === 'peel') { zoom(1 / 1.2); } else { stop(); pan(0, 90); } break;
      case 'PageUp': if (stepping) { stop(); hooks.current.onStep?.(-1); } else return; break;
      case 'PageDown': if (stepping) { stop(); hooks.current.onStep?.(1); } else return; break;
      case '+': case '=': zoom(1.2); break;
      case '-': zoom(1 / 1.2); break;
      case 'Home': onHome(); break;
      default: return;
    }
    event.preventDefault();
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || pointers.current.size >= 2) return;
    stop();
    pending.current = 0;
    if (pointers.current.size === 0) moved.current = false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (event.target instanceof Element) event.target.setPointerCapture?.(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    const last = active.get(event.pointerId);
    if (!last) return;
    const point = { x: event.clientX, y: event.clientY };
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();
    const prior = cameraRef.current;
    if (active.size === 2) {
      const before = pair(active);
      active.set(event.pointerId, point);
      const after = pair(active);
      const local = (p: Point) => ({ x: p.x - rect.left - rect.width / 2, y: p.y - rect.top - rect.height / 2 });
      commit(zoomAt(prior, prior.zoom * after.distance / Math.max(1, before.distance), fitZoom(element), local(before), local(after)), element);
    } else {
      const dx = point.x - last.x;
      const dy = point.y - last.y;
      if (!moved.current && Math.hypot(dx, dy) < 5) return;
      active.set(event.pointerId, point);
      if (stepped(mode)) {
        // Keep horizontal travel free so a wide row can still be scanned, but spend the
        // vertical axis on the model: dragging up/down is what moves a stop.
        pull.current += dy;
        pan(-dx, 0);
        moved.current = true;
        setDragging(true);
        return;
      }
      // Sample the stroke so a release can carry on with the gesture's own speed. Measured in
      // pixels per ~16ms frame, which is what `flingFrame` decays.
      if (mode === 'inertia') {
        const now = performance.now();
        const previous = stroke.current;
        if (previous) {
          const elapsed = Math.max(1, now - previous.at);
          velocity.current = {
            x: velocity.current.x * 0.35 + ((point.x - previous.point.x) / elapsed) * 16 * 0.65,
            y: velocity.current.y * 0.35 + ((point.y - previous.point.y) / elapsed) * 16 * 0.65,
          };
        }
        stroke.current = { point, at: now };
      }
      pan(-dx, -dy);
    }
    moved.current = true;
    setDragging(true);
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) return;
    setDragging(false);
    const dragged = pull.current;
    pull.current = 0;
    if (stepped(mode) && Math.abs(dragged) >= swipeThreshold) {
      // Pulling the tree down goes back in time; pushing it up goes forward.
      stop();
      hooks.current.onStep?.(dragged > 0 ? -1 : 1);
      return;
    }
    const element = view();
    const flung = Math.hypot(velocity.current.x, velocity.current.y) >= flingMinVelocity;
    if (element && mode === 'inertia' && moved.current && flung && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) coast(element);
    else {
      if (element && mode === 'inertia' && moved.current) hooks.current.onRest?.(arrivedAt({ x: cameraRef.current.x, y: cameraRef.current.y }));
      halt();
    }
  }

  // Derived during render, not in an effect: the ink and the pool of light have to be in the
  // same frame as the camera that moved them, or they lag one paint behind the tree.
  const focusPoint = focus ? oakPeople[focus] : undefined;
  const inkTrail = ink && ink.length > 1
    ? inkPath(ink.map((id) => oakPeople[id]).filter((point): point is Point => Boolean(point)), ink.length - 1)
    : '';
  // The bloodline is a route through the graph, so it can be a real path rather than a style:
  // lighting the cards along it and drawing the line between them is what makes the connection
  // legible instead of merely implied.
  const onPath = lineage && lineage.length > 1 ? new Set(lineage) : null;
  const lineageTrail = onPath
    ? inkPath(lineage!.map((id) => oakPeople[id]).filter((point): point is Point => Boolean(point)), lineage!.length - 1)
    : '';

  function revealOnFocus(event: React.FocusEvent<HTMLDivElement>) {
    if (!(event.target instanceof HTMLElement) || !event.target.matches(':focus-visible')) return;
    const frame = view()?.getBoundingClientRect();
    if (!frame) return;
    const node = event.currentTarget.getBoundingClientRect();
    const dx = node.left < frame.left + 8 ? node.left - frame.left - 8 : Math.max(0, node.right - frame.right + 8);
    const dy = node.top < frame.top + 8 ? node.top - frame.top - 8 : Math.max(0, node.bottom - frame.bottom + 8);
    if (dx || dy) { stop(); pan(dx, dy); }
  }

  return <>
    <div ref={viewport} className={`${styles.viewport}${living ? ` ${livingStyles.viewport}` : ''}`}
      data-dragging={dragging || undefined} data-distance={distance} data-mode={mode} data-look={look} data-path={onPath ? 'lit' : undefined}
      tabIndex={0} role="region" aria-label="Scrollable family tree" aria-describedby="oak-help"
      onKeyDown={keydown} onPointerDown={down} onPointerMove={move} onPointerUp={end}
      onPointerCancel={end} onLostPointerCapture={end} onClickCapture={(event) => {
        if (moved.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
      }}>
      {living && <div className={livingStyles.landscape} aria-hidden="true" style={{ transform: `translate(${(oakHome.x - camera.x) * 0.07}px, ${(oakHome.y - camera.y) * 0.07}px)` }} />}
      <div className={`${styles.scene}${living ? ` ${livingStyles.scene}` : ''}`} style={{ width: scene.width, height: scene.height,
        transform: `translate(${-camera.x * camera.zoom}px, ${-camera.y * camera.zoom}px) scale(${camera.zoom})` }}>
        {living && <LivingScenery />}
        <svg viewBox={`0 0 ${scene.width} ${scene.height}`} className={`${styles.branches}${living ? ` ${livingStyles.wires}` : ''}`} aria-hidden="true">
          {branches.map(({ key, d }) => <g key={key}><path className={styles.shadow} d={d}/><path className={styles.descendant} d={d}/></g>)}
          {marker?.confirmedDirect && <path className={livingStyles.inviteWire} d={`M${marker.anchor.x},${marker.anchor.y} Q${marker.position.x},${marker.anchor.y} ${marker.position.x},${marker.position.y}`} />}
          {lineageTrail && <path className={styles.lineage} d={lineageTrail} aria-hidden="true" />}
          {inkTrail && <path className={styles.ink} d={inkTrail} aria-hidden="true" />}
          {couples.map(({ key, a, b, center }) => {
            const d = `M${a.x},${a.y} H${b.x}`;
            return <g key={key}><path className={styles.shadow} d={d}/><path className={styles.spouseLine} d={d}/>
              <circle cx={center.x - 4} cy={center.y} r="5.5"/><circle cx={center.x + 4} cy={center.y} r="5.5"/>
            </g>;
          })}
        </svg>
        {look === 'spotlight' && focusPoint && <div className={styles.spotlight} aria-hidden="true" style={{ left: focusPoint.x, top: focusPoint.y }} />}
        {branchLabels.map(({ name, x, y }) => <span key={name} className={styles.branchLabel} aria-hidden="true" style={{ left: x, top: y }}>{name}</span>)}
        {Object.entries(oakPeople).map(([id, { x, y }]) => <div key={id} className={styles.node}
          data-near={nearness(screenDistance({ x, y }, camera))} data-lineage={onPath?.has(id) || undefined}
          style={{ left: x - cardSize.width / 2, top: y - cardSize.height / 2, width: cardSize.width }}
          onFocus={revealOnFocus}>{renderPerson(id)}</div>)}
        {marker && <div className={livingStyles.marker} style={{ left: marker.position.x, top: marker.position.y }} onFocus={revealOnFocus}>{marker.content}</div>}
      </div>
      {living && <div className={livingStyles.distance} aria-hidden="true"><span />{distance === 'canopy' ? 'Canopy view' : distance === 'near' ? 'Close-up' : 'Along the branch'}</div>}
    </div>
    <div className={`${styles.controls}${living ? ` ${livingStyles.toolbar}` : ''}`}>
      <div className={styles.zoom} aria-label="Zoom controls" role="group">
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)} disabled={camera.zoom <= minZoom}>−</button>
        <output aria-label="Zoom level" aria-live="off">{Math.round(camera.zoom * 100)}%</output>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1.2)} disabled={camera.zoom >= maxZoom}>+</button>
      </div>
      <div className={styles.shortcuts}>
        <button type="button" className={styles.home} onClick={onHome}>Back to me</button>
        <button type="button" className={styles.home} onClick={overview}>See whole tree</button>
      </div>
      <div className={styles.arrows} aria-label="Move around the tree" role="group">
        <button type="button" aria-label="Move left" onClick={() => pan(-120, 0, true)}>←</button>
        <button type="button" aria-label="Move up" onClick={() => pan(0, -120, true)}>↑</button>
        <button type="button" aria-label="Move down" onClick={() => pan(0, 120, true)}>↓</button>
        <button type="button" aria-label="Move right" onClick={() => pan(120, 0, true)}>→</button>
      </div>
    </div>
    <div className={styles.keys}>
      <p id="oak-help"><span className={styles.desktopHelp}>{model.hint}</span><span className={styles.touchHelp}>{model.touch}</span></p>
      <p className={styles.legend}><span>○○ <b>Couple</b></span><span>↳ <b>Parent to child</b></span></p>
    </div>
  </>;
}
