// Recheck after every wait: another caller may already be loading a wider period.
export async function loadHistoryOnce(
  pending: { current: Promise<void> | null },
  covered: () => boolean,
  load: () => Promise<void>
) {
  while (!covered()) {
    if (pending.current) {
      await pending.current;
      continue;
    }
    const task = load();
    pending.current = task;
    try {
      await task;
    } finally {
      if (pending.current === task) pending.current = null;
    }
    return;
  }
}
