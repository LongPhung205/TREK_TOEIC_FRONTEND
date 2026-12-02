const VIETNAM_OFFSET = '+07:00';

export function hasSessionStarted(sessionDate: string, startTime: string): boolean {
  if (!sessionDate || !startTime) return false;
  const time = startTime.length === 5 ? `${startTime}:00` : startTime;
  const startTimestamp = Date.parse(`${sessionDate}T${time}${VIETNAM_OFFSET}`);
  return Number.isFinite(startTimestamp) && Date.now() >= startTimestamp;
}
