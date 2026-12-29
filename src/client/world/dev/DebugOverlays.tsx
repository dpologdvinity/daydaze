// Optional 3D debug overlays rendered inside the Canvas by DevProbe:
// walkable area polygon/blocker wireframe outlines, shadow camera frustum helpers,
// and vertex normals on the selected mesh. Development only.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { VertexNormalsHelper } from "three-stdlib";
import type { WalkArea } from "../../../game/area.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { isMesh } from "../guards.ts";
import { useDev } from "./store.ts";

/** Appends the polygon's closed outline as line-segment vertex pairs at height `y` (x, y, z triples; a 1-point polygon adds none). */
function pushPolygonEdges(
  out: number[],
  polygon: readonly Vec2[],
  y: number,
): void {
  const n = polygon.length;
  if (n < 2) return;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    out.push(a[0], y, a[1], b[0], y, b[1]);
  }
}

/** One LineSegments of every polygon's outline, drawn over the scene (no depth test); null when there is nothing to draw. */
function buildLineSegments(
  polygons: readonly (readonly Vec2[])[],
  color: number,
  y: number,
): THREE.LineSegments | null {
  const vertices: number[] = [];
  for (const poly of polygons) pushPolygonEdges(vertices, poly, y);
  if (vertices.length === 0) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  const mat = new THREE.LineBasicMaterial({ color, depthTest: false });
  const lines = new THREE.LineSegments(geom, mat);
  lines.renderOrder = 998;
  return lines;
}

/**
 * Mounts the optional overlays the View tab switches on: the walkable area
 * (`area`), shadow-camera frusta and the selected mesh's vertex normals.
 * Each effect adds its helper to the scene and removes and disposes it on
 * cleanup; renders nothing itself.
 */
export function DebugOverlays({ area }: { area: WalkArea }) {
  const scene = useThree((s) => s.scene);
  const { showWalkArea, showShadowFrustums, showNormals, selection } = useDev();
  // live helpers, kept so the frame loop can refresh them
  const frustumHelpers = useRef<THREE.CameraHelper[]>([]);
  const normalsHelper = useRef<VertexNormalsHelper | null>(null);

  // Walkable area surfaces (cyan) and blockers (amber) at y = 0.05.
  useEffect(() => {
    if (!showWalkArea) return;
    const surfaces = buildLineSegments(area.surfaces, 0x22d3ee, 0.05);
    const blockers = buildLineSegments(area.blockers, 0xf59e0b, 0.05);
    if (surfaces) scene.add(surfaces);
    if (blockers) scene.add(blockers);
    return () => {
      if (surfaces) {
        surfaces.removeFromParent();
        surfaces.geometry.dispose();
        if (surfaces.material instanceof THREE.Material) {
          surfaces.material.dispose();
        }
      }
      if (blockers) {
        blockers.removeFromParent();
        blockers.geometry.dispose();
        if (blockers.material instanceof THREE.Material) {
          blockers.material.dispose();
        }
      }
    };
  }, [scene, area, showWalkArea]);

  // Directional light shadow camera frustum helpers.
  useEffect(() => {
    if (!showShadowFrustums) return;
    const helpers: THREE.CameraHelper[] = [];
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.DirectionalLight &&
        obj.castShadow &&
        obj.shadow.camera
      ) {
        const helper = new THREE.CameraHelper(obj.shadow.camera);
        helper.renderOrder = 997;
        helpers.push(helper);
        scene.add(helper);
      }
    });
    frustumHelpers.current = helpers;
    return () => {
      for (const h of helpers) {
        h.removeFromParent();
        h.dispose();
      }
      frustumHelpers.current = [];
    };
  }, [scene, showShadowFrustums]);

  // Vertex normals helper on the currently selected mesh.
  useEffect(() => {
    if (!showNormals || !selection || !isMesh(selection.object)) return;
    const helper = new VertexNormalsHelper(selection.object, 0.15, 0x38bdf8);
    helper.renderOrder = 999;
    scene.add(helper);
    normalsHelper.current = helper;
    return () => {
      helper.removeFromParent();
      helper.dispose();
      normalsHelper.current = null;
    };
  }, [scene, showNormals, selection]);

  // frusta and normals follow their lights and mesh, so refresh each frame
  useFrame(() => {
    for (const h of frustumHelpers.current) h.update();
    normalsHelper.current?.update();
  });

  return null;
}
