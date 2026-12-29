// Thrift Temple's Meshy decor: the Orchid Rail on the back wall's east half,
// hung with the shop's own garments. It is optional: AssetSlot lets the shop
// carry on if the model fails to load, and the garments go with it. Used by
// ../ThriftTemple.tsx; the rail's placement is ORCHID_RAIL in
// src/game/venues/dining/thriftTemple.ts. Part of the shops rooms (see
// ../README.md).
import { useEffect, useMemo } from "react";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { ORCHID_RAIL } from "../../../../game/venues/dining/thriftTemple.ts";
import { seeded } from "../food/real/kit.ts";
import {
  GARMENT_COLORS,
  GARMENT_GEO,
  HANGER_GEO,
  fabricTexture,
  fillRow,
  spineMesh,
  type Spine,
} from "../../real/shop.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/** The model's bar, before scaling by ORCHID_RAIL.scale: 1.5 m up, running 0.61 m either side of its middle. */
const BAR_Y = 1.5;
const BAR_HALF = 0.61;

/**
 * Shirts hung in hue order along the bar, each on a wire hanger: two instanced
 * draws. Built once and disposed on unmount (its own cloth texture included).
 */
function RailStock() {
  const stock = useMemo(() => {
    const rnd = seeded(2113);
    const {
      at: [x, z],
      scale: s,
    } = ORCHID_RAIL;
    const half = (BAR_HALF - 0.05) * s;
    const row = fillRow(
      { a: [x - half, z], b: [x + half, z], y: 0, yaw: 0, maxH: 1.0, d: 0.42 },
      rnd,
      GARMENT_COLORS.length,
      { minH: 0.5, wMin: 0.03, wMax: 0.06 },
    );
    const shirts: Spine[] = row.map((g, i) => ({
      ...g,
      y: BAR_Y * s - g.h,
      color: Math.floor((i / row.length) * GARMENT_COLORS.length + rnd() * 1.2),
    }));
    const hangers: Spine[] = shirts.map((g) => ({
      ...g,
      y: g.y + g.h * 0.88,
      h: 0.12,
      w: 0.012,
      lean: 0,
    }));
    const cloth = fabricTexture();
    return {
      cloth,
      meshes: [
        spineMesh(shirts, GARMENT_COLORS, 0.9, cloth, 0.16, GARMENT_GEO),
        spineMesh(hangers, ["#b9bdc2"], 0.4, cloth, 0, HANGER_GEO),
      ],
    };
  }, []);
  useEffect(
    () => () => {
      for (const m of stock.meshes) {
        for (const mat of [m.material].flat()) mat.dispose();
        m.dispose();
      }
      stock.cloth.dispose();
    },
    [stock],
  );
  return (
    <>
      {stock.meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

/** The rail standing on its own base plates, its bar facing the shop (the model and the stock load or fail together). */
export function OrchidRail() {
  const {
    at: [x, z],
    scale,
  } = ORCHID_RAIL;
  return (
    <AssetSlot>
      <Prop
        model="thrift-temple-rail"
        dir={meshyDir("thrift-temple-rail")}
        width={1.532 * scale}
        depth={0.811 * scale}
        height={1.8 * scale}
        position={[x, 0, z]}
      />
      <RailStock />
    </AssetSlot>
  );
}
