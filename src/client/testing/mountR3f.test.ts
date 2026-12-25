// Test helper: mounts React Three Fiber elements in Node, with no WebGL or
// DOM. R3F's reconciler runs fine in Node when given a canvas stub and a stub
// renderer (the same approach as @react-three/test-renderer), so components
// and hooks can run their effects, and `frames` steps their `useFrame` loops
// by hand. The stub renderer draws nothing; tests assert on the scene graph.
import { createElement, type ReactElement } from "react";
import * as THREE from "three";
import {
  act,
  createRoot,
  extend,
  type Catalogue,
  type ConstructorRepresentation,
  useThree,
  type RootState,
} from "@react-three/fiber";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
// R3F reads JSX tags from its catalogue; the app code gets this from the lib's entry
const isConstructor = (v: unknown): v is ConstructorRepresentation =>
  typeof v === "function";
const catalogue: Catalogue = {};
for (const [name, value] of Object.entries(THREE))
  if (isConstructor(value)) catalogue[name] = value;
extend(catalogue);

/** The stubs are structural fakes; these guards are where they become the DOM and three.js types. */
const asCanvas = (_x: object): _x is HTMLCanvasElement => true;
const asRenderer = (_x: object): _x is THREE.WebGLRenderer => true;

/** The few canvas members R3F touches; nothing is drawn. */
const canvasStub = {
  width: 800,
  height: 600,
  clientWidth: 800,
  clientHeight: 600,
  style: {},
  addEventListener() {},
  removeEventListener() {},
  getContext: () => null,
  setPointerCapture() {},
  releasePointerCapture() {},
  getBoundingClientRect: () => ({
    width: 800,
    height: 600,
    left: 0,
    top: 0,
    right: 800,
    bottom: 600,
    x: 0,
    y: 0,
  }),
};

/** Wrap anything that sets state outside a render (a store, a dev pin). */
export { act };

/** Roots alive now; the stand-in `window` lives while there is one. */
let mounts = 0;

export type Mounted = {
  /** The R3F state (scene, camera, ...) as of the last render. */
  state(): RootState;
  scene: THREE.Scene;
  /** Re-renders with a new element. */
  render(element: ReactElement): Promise<void>;
  /** Runs `n` frames of `dt` seconds each (the `useFrame` callbacks). */
  frames(n?: number, dt?: number): Promise<void>;
  unmount(): Promise<void>;
};

/** Mounts `element` in a fresh R3F root; call `unmount` when done. */
export async function mountR3f(element: ReactElement): Promise<Mounted> {
  const canvas = { ...canvasStub };
  const renderer = {
    domElement: canvas,
    shadowMap: { enabled: false, type: 0 },
    xr: {
      enabled: false,
      addEventListener() {},
      removeEventListener() {},
      setAnimationLoop() {},
    },
    outputColorSpace: "srgb",
    toneMapping: 0,
    toneMappingExposure: 1,
    info: { render: { calls: 0, triangles: 0 }, reset() {} },
    setPixelRatio() {},
    setSize() {},
    setClearColor() {},
    render() {},
    dispose() {},
    forceContextLoss() {},
    getContext: () => null,
  };
  // components use window.setInterval and friends; other suites assert there
  // is no window, so it exists only while something is mounted
  if (mounts++ === 0)
    Object.defineProperty(globalThis, "window", {
      value: globalThis,
      configurable: true,
    });
  let latest: RootState | null = null;
  const Probe = () => {
    latest = useThree();
    return null;
  };
  const wrap = (el: ReactElement) =>
    createElement("group", null, createElement(Probe), el);
  if (!asCanvas(canvas) || !asRenderer(renderer))
    throw new Error("unreachable: the guards accept every stub");
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({
      gl: () => renderer,
      frameloop: "never",
      size: { width: 800, height: 600, top: 0, left: 0 },
    });
    root.render(wrap(element));
  });
  const state = (): RootState => {
    if (!latest) throw new Error("R3F root has not rendered yet");
    return latest;
  };
  // R3F's frameloop "never" takes elapsed time in seconds
  let clock = 0;
  return {
    state,
    get scene() {
      return state().scene;
    },
    async render(next) {
      await act(async () => {
        root.render(wrap(next));
      });
    },
    async frames(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        clock += dt;
        await act(async () => {
          state().advance(clock);
        });
      }
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      if (--mounts === 0) Reflect.deleteProperty(globalThis, "window");
    },
  };
}
