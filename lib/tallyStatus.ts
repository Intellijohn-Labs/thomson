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

/** Plain-words label for staff. The stored value (TS.*) is unchanged. */
export const statusLabel = (status: string) =>
  status === TS.pending ? 'Not sent to Tally'
    : status === TS.synced ? 'Sent to Tally'
      : status === TS.edited ? 'Changed after sending'
        : status === TS.check ? 'Please check in Tally'
          : status;

export const statusHelp = (status: string) =>
  status === TS.edited ? 'This bill was changed after it was sent to Tally. Sending it again may create a second entry in Tally.'
    : status === TS.check ? 'Tally accepted only some of the bills in this batch. Please look in Tally before sending again.'
      : '';
