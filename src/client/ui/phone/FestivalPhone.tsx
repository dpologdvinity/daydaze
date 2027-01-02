// The phone's city events app uses the same annual dates as the map, with
// local reminder controls and one tap to the existing city navigation.
import { Dialog } from "../../../minigames/Dialog.tsx";
import { useFestivalDiscovery } from "../../city/events/festivalDiscovery.ts";
import { EventCalendar } from "../panels/EventCalendar.tsx";
import "./phone.css";

export function FestivalPhone({
  onClose,
  onOpenMap,
}: {
  onClose: () => void;
  onOpenMap?: (() => void) | undefined;
}) {
  const discovery = useFestivalDiscovery();
  return (
    <Dialog
      title="City events"
      subtitle="Weekly events and annual celebrations"
      onClose={onClose}
      className="phone-app"
    >
      {!onOpenMap &&
        discovery.source === "live" &&
        discovery.rows.some((row) => row.on) && (
          <p>Return to the city streets to open the city map.</p>
        )}
      <EventCalendar discovery={discovery} actions={{ onShowMap: onOpenMap }} />
    </Dialog>
  );
}
