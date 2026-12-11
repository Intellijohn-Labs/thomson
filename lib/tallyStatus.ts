// tallyStatus is a plain String column, so these values need no schema change.
export const TS = {
  pending: 'Pending',
  synced: 'Synced',
  edited: 'Edited after sync',
  check: 'Check in Tally',
} as const;

export const ALL_STATUSES = [TS.pending, TS.synced, TS.edited, TS.check] as const;

/** Anything other than Pending is skipped by push unless "force" is ticked. */
export const isPushBlocked = (status: string) => status !== TS.pending;

export const statusClass = (status: string) =>
  status === TS.synced ? 'bg-emerald-100 text-emerald-800'
    : status === TS.pending ? 'bg-amber-100 text-amber-800'
      : 'bg-orange-100 text-orange-800'; // edited / needs checking: attention, but red is kept for errors
