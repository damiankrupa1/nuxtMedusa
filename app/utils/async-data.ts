import type { AsyncDataRequestStatus } from '#app'

// Whether a section should show its loading placeholder: nothing to show yet
// and the request has not finished. Never `status === 'pending'` alone:
// - Once loading has finished a `null` (Payload unconfigured, down or invalid)
//   or an `error` renders nothing, otherwise an outage would be a placeholder
//   that never goes away. A placeholder is not a fallback.
// - When the key changes (the draft preview's `<key>:preview`) the status goes
//   back to `pending` while the previous data is kept; the section stays.
export const isLoadingWithoutData = (
  data: unknown,
  status: AsyncDataRequestStatus,
) => !data && (status === 'idle' || status === 'pending')
