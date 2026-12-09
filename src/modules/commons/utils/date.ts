/** Today's date as YYYY-MM-DD in local time. toISOString() is UTC: after 21:00 in Argentina it is already tomorrow. */
export function todayLocal(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
