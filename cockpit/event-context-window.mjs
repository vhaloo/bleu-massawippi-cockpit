/** A bounded global window must never erase the open event's full snapshot. */
export function mergeEventWindow(rows, key, snapshot = null) {
  const grouped = new Map();
  for (const row of rows) {
    const id = String(row[key] || "");
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(row);
  }
  // The existing targeted listener is authoritative for the open event,
  // including an empty result after an archive/removal. No extra network read.
  if (snapshot?.eventId && Array.isArray(snapshot.rows)) {
    grouped.set(snapshot.eventId, [...snapshot.rows]);
  }
  return grouped;
}

// Firestore re-creates objects for unchanged rows. Compare values, not
// identities or serialized copies of the media payloads. Array order matters.
function sameSnapshot(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
  if (typeof left.isEqual === "function") return left.isEqual(right);
  if (left instanceof Date) return left.getTime() === right.getTime();
  if (Array.isArray(left)) {
    return left.length === right.length && left.every((value, i) => sameSnapshot(value, right[i]));
  }
  if (Object.getPrototypeOf(left) !== Object.prototype && Object.getPrototypeOf(left) !== null) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && sameSnapshot(left[key], right[key]));
}

export function changedEventIds(previous, next) {
  const changed = new Set();
  for (const [id, value] of next) {
    if (!previous.has(id) || !sameSnapshot(previous.get(id), value)) changed.add(id);
  }
  for (const id of previous.keys()) if (!next.has(id)) changed.add(id);
  return changed;
}

// A full render remains necessary on mount or rebuild. A live edit should
// leave unrelated galleries, keyboard focus and conversation scroll intact.
export function createEventCardUpdater({
  state, document, renderMediaForCard, renderWorkflow, renderCommentThread, renderEditorialDecision
}) {
  return function updateEventCards(key, next) {
    const changed = changedEventIds(state[key], next);
    state[key] = next;
    if (!changed.size) return false;
    document.querySelectorAll(".post[data-item-id]").forEach(card => {
      if (!changed.has(card.dataset.itemId)) return;
      if (key === "decisions") return renderEditorialDecision(card);
      renderMediaForCard(card);
      renderWorkflow(card);
      if (key === "commentsByEvent") renderCommentThread(card);
    });
    return true;
  };
}
