// Background page (manifest "background_url"). Owlbear loads it, hidden, for
// every player in the room for as long as the extension is enabled - whether
// or not they have the popover open. Its one job: show each roll that's
// broadcast in the room as an Owlbear notification, so everyone sees every
// roll. (The popover used to do this, so players with it closed missed them.)

import OBR from "@owlbear-rodeo/sdk";
import { onRollChannel } from "./obr";
import { rollNotificationText, rollNotificationVariant } from "./notify";

OBR.onReady(() => {
  onRollChannel((message) => {
    if (message.kind !== "roll") return;
    OBR.notification.show(rollNotificationText(message.entry), rollNotificationVariant(message.entry));
  });
});
