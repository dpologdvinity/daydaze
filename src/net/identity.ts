// Who a session belongs to, as the server reports it (the identity part of
// the /api guest and account replies). Part of src/net; used by the client
// library in client/ to validate that reply before trusting it.
import { isValidDisplayName } from "../game/save.ts";
import { isNetworkId } from "./networkProtocol.ts";

/** Who a session belongs to, as the server reports it. */
export type Identity = {
  id: string;
  name: string;
  isGuest: boolean;
  isAdmin: boolean;
};

/** Validates an untrusted reply body; null if any field is missing or mistyped. */
export function parseIdentity(value: unknown): Identity | null {
  const f = new Map<string, unknown>(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
  const id = f.get("id");
  const name = f.get("name");
  const isGuest = f.get("isGuest");
  const isAdmin = f.get("isAdmin");
  return isNetworkId(id) &&
    isValidDisplayName(name) &&
    typeof isGuest === "boolean" &&
    typeof isAdmin === "boolean"
    ? { id, name, isGuest, isAdmin }
    : null;
}
