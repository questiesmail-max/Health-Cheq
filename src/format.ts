const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export const formatDate = (ts: number) => dateTime.format(ts)

export const shortId = (deviceId: string) => deviceId.slice(0, 8)
