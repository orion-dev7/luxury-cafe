import { Category } from "@/types";

/**
 * Checks if a category is available based on current system time vs availabilityTimes.
 */
export function isCategoryAvailableNow(category: Category): boolean {
  if (!category.availabilityTimes) return true;

  const { startTime, endTime } = category.availabilityTimes;
  if (!startTime || !endTime) return true;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [startHour, startMin] = startTime.split(":").map(Number);
  const [endHour, endMin] = endTime.split(":").map(Number);

  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else {
    // Overnight availability range (e.g., 22:00 to 04:00)
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
}
