// The Velvet Room's materials. Module-level so every piece that uses one
// batches into a single mesh.
import * as THREE from "three";

// Oxblood leather-and-velvet upholstery for the booth.
export const VELVET = new THREE.MeshPhysicalMaterial({
  color: "#33090f",
  sheen: 0.35,
  sheenColor: new THREE.Color("#7a3038"),
  sheenRoughness: 0.5,
  roughness: 0.62,
});

// The back bar's antique mirror: dark, warm and a little foxed, not chrome.
export const MIRROR = new THREE.MeshStandardMaterial({
  color: "#85735e",
  metalness: 0.85,
  roughness: 0.28,
  emissive: "#2a170a",
  emissiveIntensity: 1,
});

// Cocktail glass on the booth table and bar (Props.tsx).
export const GLASS = new THREE.MeshStandardMaterial({
  color: "#ffe8d0",
  metalness: 0.1,
  roughness: 0.02,
  transparent: true,
  opacity: 0.3,
  envMapIntensity: 2,
});

// Aged brass for the booth's piping, buttons and rings.
export const BRASS_METAL = new THREE.MeshStandardMaterial({
  color: "#a8843f",
  metalness: 0.9,
  roughness: 0.35,
});

// A table top: dark stained wood.
export const WOOD_TOP = new THREE.MeshStandardMaterial({
  color: "#2a190f",
  roughness: 0.4,
  metalness: 0.05,
});

// A candle flame, past 1.0 so it blooms.
export const CANDLE_GLOW = new THREE.MeshBasicMaterial({
  color: new THREE.Color("#ffc27a").multiplyScalar(2.5),
  toneMapped: false,
});
