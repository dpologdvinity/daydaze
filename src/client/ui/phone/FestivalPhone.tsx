// The phone's city events app uses the same annual dates as the map, with
// local reminder controls and one tap to the existing city navigation.
import { Dialog } from "../../../minigames/Dialog.tsx";
import { useFestivalDiscovery } from "../../city/events/festivalDiscovery.ts";
import { AnnualFestivalCalendar } from "../panels/EventCalendar.tsx";
import "./phone.css";

export function FestivalPhone({
  onClose,
  onOpenMap,
}: {
  onClose: () => void;
  onOpenMap?: (() => void) | undefined;
}) {
  const { rows, source, tier } = useFestivalDiscovery();
  return (
    <Dialog
      title="City events"
      subtitle="Annual celebrations · New York time"
      onClose={onClose}
      className="phone-app"
    >
      {!rows.length ? (
        <p>No annual celebrations are scheduled yet.</p>
      ) : (
        <>
          {!onOpenMap && source === "live" && (
            <p>Return to the city streets to open the city map.</p>
          )}
          <AnnualFestivalCalendar
            rows={rows}
            source={source}
            tier={tier}
            actions={{ onShowMap: onOpenMap }}
          />
        </>
      )}
    </Dialog>
  );
}
