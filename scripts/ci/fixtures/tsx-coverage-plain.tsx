// A typed TSX dependency without JSX has no synthetic runtime import. Its
// ordinary leading source-map segment should remain intact.
export function fixtureTitle(): string {
  return "Coverage";
}
