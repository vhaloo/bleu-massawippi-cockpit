// Keep each query bounded while retaining the complete chronological register.
// A changed page boundary replaces its dependent listeners; partial pages are
// never delivered as a complete calendar while the new tail is still loading.
export function observePaginatedSchedule({ subscribePage, onRows, onError, pageSize = 120 }) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Invalid schedule page size.');
  const pages = new Map();
  let stopped = false;
  // Keep only the last decoded page. Firestore supplies a delta relative to
  // that listener, including removals. Rebuild in snapshot order and drop
  // entries absent from the new page, even when the boundary moves.
  function decodePage(page, snapshot) {
    let changed = null;
    if (page.ready && typeof snapshot.docChanges === 'function') {
      changed = new Set(snapshot.docChanges().map(change => change.doc.id));
    }
    const rows = new Map();
    for (const item of snapshot.docs) {
      const previous = page.rows.get(item.id);
      rows.set(item.id, previous && changed && !changed.has(item.id)
        ? previous : { id: item.id, ...item.data() });
    }
    return rows;
  }
  function removeFrom(index) {
    for (const [number, page] of pages) if (number >= index) {
      pages.delete(number);
      page.unsubscribe?.();
    }
  }
  function publishComplete() {
    if (stopped) return;
    const documents = new Map();
    for (let number = 0; ; number++) {
      const page = pages.get(number);
      if (!page?.ready) return;
      for (const [id, row] of page.rows) documents.set(id, row);
      if (page.rows.size < pageSize) break;
    }
    onRows([...documents.values()].sort((a, b) =>
      String(a.dateIso || a.dateKey || '').localeCompare(String(b.dateIso || b.dateKey || '')) || a.id.localeCompare(b.id)));
  }
  function listen(number, cursor = null, cursorKey = '') {
    const page = { ready: false, rows: new Map(), cursorKey, unsubscribe: null };
    pages.set(number, page);
    const unsubscribe = subscribePage(cursor, snapshot => {
      if (stopped || pages.get(number) !== page) return;
      page.rows = decodePage(page, snapshot);
      page.ready = true;
      if (snapshot.docs.length === pageSize) {
        const last = snapshot.docs.at(-1);
        const boundary = last.id + '\n' + String(page.rows.get(last.id)?.dateIso || '');
        if (pages.get(number + 1)?.cursorKey !== boundary) {
          removeFrom(number + 1);
          listen(number + 1, last, boundary);
          return; // The tail publishes once, even with synchronous adapters.
        }
      } else removeFrom(number + 1);
      publishComplete();
    }, error => {
      if (stopped || pages.get(number) !== page) return;
      page.ready = false;
      onError?.(error);
    }, number);
    // Also support subscriptions whose first callback runs synchronously.
    if (stopped || pages.get(number) !== page) unsubscribe?.();
    else page.unsubscribe = unsubscribe;
  }
  try { listen(0); } catch (error) { stopped = true; removeFrom(0); throw error; }
  return () => { stopped = true; removeFrom(0); };
}
