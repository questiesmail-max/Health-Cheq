const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

/** A changed record can hold any date; it must show as changed, not crash the screen. */
export function formatDate(ts: number) {
  const date = new Date(Number(ts))
  return Number.isNaN(date.getTime()) ? 'Unknown date' : dateTime.format(date)
}

export const shortId = (deviceId: string) => deviceId.slice(0, 8)
