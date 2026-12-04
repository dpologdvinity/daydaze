# Vehicle: simple car body

Function: `vehicle.py` `build_car_body(length, width, height, wheelbase, wheel_radius)` returns a dict: `body` (slots 0 paint, 1 glass), `wheel_fl/fr/rl/rr`, `headlights`, `head1`, `taillights`, `tail1`. Raises ValueError for impossible proportions. Score: about 5 (recognizable blockout; the nose, arches and shut lines are crude).

## Key insight

Real car modelers start from the side silhouette with real proportions (compact: 4.2 x 1.8 x 1.45 m, wheelbase 2.6 m, 0.64 m wheels, 0.14 m ground clearance, belt line near 0.95 m), then make the greenhouse narrower than the body (tumblehome), cut generous wheel arches, and keep panel gaps at about 4 mm. Glass is a material on the cabin faces, not a floating shell (a separate shell hid inside the body in my first attempt).

## Chain

1. Side polygon (13 points: nose, hood, windshield base, A/C pillars, roof, rear deck) -> extrude across Y 1.8 m.
2. Taper vertices above the belt line (z > 0.95) toward the center by 0.18 over 0.5 m.
3. Bevel 6 cm, 4 segments, angle limit 25 degrees; apply.
4. Wheel arches: cylinder along Y radius = wheel + 0.07 m, EXACT Boolean difference, one per wheel (apply each).
5. Panel gaps: 4 mm wide, 6 mm deep cutters for doors (3 per side) and hood/trunk shut lines; one Boolean at a time.
6. Wheels: cylinders r 0.32, depth 0.22, bevel 3 cm. Lights: small blocks (give them an emissive material).
7. Glass: faces with center z > 0.99, |normal.z| < 0.8, between the pillars (skip a 18 cm B-pillar) get material slot 1.

## Common mistakes

- Wheels at the body corners (wheelbase 55-65 percent of length); no ground clearance; wheel arches same size as the tire.
- Flat-sided greenhouse; razor-sharp edges (everything on a car has a radius).
- Flakes at real scale on a car-size object alias; use `flake_scale` 400-800 for previews.

## Sources

No suitable captioned vehicle-modeling tutorial turned up in search (results were unrelated videos), so this recipe encodes standard side-profile blockout practice and the paint recipe above. Treat as a starting point, not an expert-verified workflow.
