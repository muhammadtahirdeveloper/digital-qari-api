const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Get the current day of the week (0-6) in a given timezone.
 */
export function getDayOfWeek(timezone: string): number {
  const now = new Date();
  const formatted = now.toLocaleDateString("en-US", { weekday: "long", timeZone: timezone });
  return DAY_NAMES.indexOf(formatted);
}

/**
 * Get current time string "HH:MM" in a given timezone.
 */
export function getCurrentTime(timezone: string): string {
  const now = new Date();
  return now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: timezone, hour12: false });
}

/**
 * Parse "HH:MM" into a Date for today in the given timezone.
 */
export function parseTimeToday(time: string, timezone: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-CA", { timeZone: timezone }); // YYYY-MM-DD
  const isoStr = `${dateStr}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`;

  // Create date in the target timezone by computing offset
  const utcDate = new Date(isoStr + "Z");
  const targetOffset = getTimezoneOffsetMs(timezone);
  return new Date(utcDate.getTime() - targetOffset);
}

/**
 * Get timezone offset in milliseconds.
 */
function getTimezoneOffsetMs(timezone: string): number {
  const now = new Date();
  const utcStr = now.toLocaleString("en-US", { timeZone: "UTC" });
  const tzStr = now.toLocaleString("en-US", { timeZone: timezone });
  return new Date(tzStr).getTime() - new Date(utcStr).getTime();
}

/**
 * Get remaining seconds until a target time.
 */
export function getRemainingSeconds(endTime: Date): number {
  return Math.max(0, Math.floor((endTime.getTime() - Date.now()) / 1000));
}

/**
 * Get day name from day number.
 */
export function getDayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? "Unknown";
}

/**
 * Check if current time is within a time slot range.
 */
export function isWithinSlot(startTime: string, endTime: string, timezone: string): boolean {
  const current = getCurrentTime(timezone);
  return current >= startTime && current <= endTime;
}

/**
 * Check if current time is before a slot (class hasn't started yet).
 */
export function isBeforeSlot(startTime: string, timezone: string): boolean {
  const current = getCurrentTime(timezone);
  return current < startTime;
}
