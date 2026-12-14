// How the definition card reacts when the pointer moves.
// closeOnLeave defaults to false: the card stays up long enough to move onto
// it and select the text. When it is true, the card exists only while the
// pointer is on the hovered character, and the card itself does not take hits.

export const DEFAULT_CLOSE_ON_LEAVE = false;

export function nextCloseOnLeave(value) {
  return value !== true;
}

export function closeOnLeaveNotice(value) {
  return value === true ? "Close on leave: on" : "Close on leave: off";
}

export function cardAcceptsPointer(closeOnLeave) {
  return closeOnLeave !== true;
}

/**
 * @param {{ closeOnLeave?: boolean, pinned?: boolean, visibleKey?: string, hitKey?: string }} state
 * visibleKey is the character currently shown, or "" when the card is hidden.
 * hitKey is the character under the pointer, or "" when the pointer is not on one.
 * In close-on-leave mode the card does not capture the pointer, so a pointer
 * that has moved onto the card is reported here as an empty hitKey.
 * @returns {{ type: "show" | "keep" | "stay" | "hide", immediate?: boolean }}
 */
export function decideHover({ closeOnLeave = false, pinned = false, visibleKey = "", hitKey = "" } = {}) {
  const onCharacter = hitKey !== "";
  if (closeOnLeave === true) {
    if (!onCharacter) return { type: "hide", immediate: true };
    if (hitKey === visibleKey) return { type: "keep" };
    return { type: "show" };
  }
  if (pinned) return { type: "stay" };
  if (!onCharacter) return { type: "hide", immediate: false };
  if (hitKey === visibleKey) return { type: "keep" };
  return { type: "show" };
}
