// Registry of every NPC role's handwritten line bank, keyed by role id. Adding
// a role means a new role file, its id in ROLE_IDS (types.ts) and an entry
// here; the Record type makes a missing bank a type error.

import { potterBank, potteryRegularBank } from "./potter.ts";
import { bartenderBank } from "./bartender.ts";
import { floristBank } from "./florist.ts";
import { bouncerBank } from "./bouncer.ts";
import { djBank } from "./dj.ts";
import { clubDancerBank } from "./club-dancer.ts";
import { coatCheckBank } from "./coat-check.ts";
import { serverBank } from "./server.ts";
import { regularBank } from "./regular.ts";
import { streetFoodVendorBank } from "./street-food-vendor.ts";
import { cashierBank } from "./cashier.ts";
import { stylistBank } from "./stylist.ts";
import { nailTechBank } from "./nail-tech.ts";
import { piercerBank } from "./piercer.ts";
import { lifeguardBank } from "./lifeguard.ts";
import { snackCashierBank } from "./snack-cashier.ts";
import { swimmerBank } from "./swimmer.ts";
import { rideOperatorBank } from "./ride-operator.ts";
import { ticketCashierBank } from "./ticket-cashier.ts";
import { carnivalBarkerBank } from "./carnival-barker.ts";
import { pitCrewBank } from "./pit-crew.ts";
import { cottonCandyVendorBank } from "./cotton-candy-vendor.ts";
import { produceVendorBank } from "./produce-vendor.ts";
import { bandleaderBank } from "./bandleader.ts";
import { guardBank } from "./guard.ts";
import { policeBank } from "./police.ts";
import { taxiDriverBank } from "./taxi-driver.ts";
import { motoristBank } from "./motorist.ts";
import { fightWitnessBank } from "./fight-witness.ts";
import { pedestrianBank } from "./pedestrian.ts";
import { hikerBank } from "./hiker.ts";
import { captainBank } from "./captain.ts";
import { crewBank } from "./crew.ts";
import { gardenerBank } from "./gardener.ts";
import { dealerBank } from "./dealer.ts";
import { flashMobberBank } from "./flash-mobber.ts";
import { fanBank } from "./fan.ts";
import { stormWatcherBank } from "./storm-watcher.ts";
import { gridCrewBank } from "./grid-crew.ts";
import { grocerBank } from "./grocer.ts";
import { harbormasterBank } from "./harbormaster.ts";
import { anglerBank } from "./angler.ts";
import { galleristBank } from "./gallerist.ts";
import { farmhandBank } from "./farmhand.ts";
import { budtenderBank } from "./budtender.ts";
import {
  carShopperBank,
  inmateBank,
  nurseBank,
  patientBank,
  tagAttendantBank,
  tagPlayerBank,
  salespersonBank,
  thriftShopperBank,
} from "./venue-folk.ts";
import type { DialogueRole, RoleBank } from "./types.ts";

/**
 * Each dialogue role's line bank; pickLine reads from here unless a test passes
 * its own bank.
 */
export const LINE_BANKS: Record<DialogueRole, RoleBank> = {
  potter: potterBank,
  "pottery-regular": potteryRegularBank,
  florist: floristBank,
  bartender: bartenderBank,
  bouncer: bouncerBank,
  dj: djBank,
  "club-dancer": clubDancerBank,
  "coat-check": coatCheckBank,
  server: serverBank,
  regular: regularBank,
  cashier: cashierBank,
  "street-food-vendor": streetFoodVendorBank,
  stylist: stylistBank,
  budtender: budtenderBank,
  "nail-tech": nailTechBank,
  piercer: piercerBank,
  lifeguard: lifeguardBank,
  "snack-cashier": snackCashierBank,
  swimmer: swimmerBank,
  "ride-operator": rideOperatorBank,
  "ticket-cashier": ticketCashierBank,
  "carnival-barker": carnivalBarkerBank,
  "pit-crew": pitCrewBank,
  "cotton-candy-vendor": cottonCandyVendorBank,
  "produce-vendor": produceVendorBank,
  bandleader: bandleaderBank,
  guard: guardBank,
  police: policeBank,
  "taxi-driver": taxiDriverBank,
  hiker: hikerBank,
  captain: captainBank,
  crew: crewBank,
  gardener: gardenerBank,
  dealer: dealerBank,
  motorist: motoristBank,
  pedestrian: pedestrianBank,
  "fight-witness": fightWitnessBank,
  "flash-mobber": flashMobberBank,
  fan: fanBank,
  "storm-watcher": stormWatcherBank,
  "grid-crew": gridCrewBank,
  nurse: nurseBank,
  patient: patientBank,
  inmate: inmateBank,
  "car-shopper": carShopperBank,
  "thrift-shopper": thriftShopperBank,
  "tag-player": tagPlayerBank,
  "tag-attendant": tagAttendantBank,
  salesperson: salespersonBank,
  grocer: grocerBank,
  harbormaster: harbormasterBank,
  angler: anglerBank,
  gallerist: galleristBank,
  farmhand: farmhandBank,
};
