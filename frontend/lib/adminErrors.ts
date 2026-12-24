import { ApiError } from "./api/client";

type Translate = (en: string, am?: string, om?: string) => string;

/**
 * Logs an admin request failure and returns a localized, user-safe message.
 * Server error strings are intentionally not surfaced raw in the UI.
 */
export function adminErrorMessage(error: unknown, t: Translate): string {
  console.error("Admin request failed", error);

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return t(
        "Your session has expired. Please sign in again.",
        "የእርስዎ ክፍለ ጊዜ አልፏል። እባክዎ እንደገና ይግቡ።",
        "Yeroon keessan darbee jira. Maaloo irra deebi'ii seenaa.",
      );
    }
    if (error.status === 403) {
      return t(
        "You do not have permission to do that.",
        "ይህን ለማድረግ ፈቃድ የለዎትም።",
        "Kana gochuuf hayyama hin qabdan.",
      );
    }
    if (error.status === 404) {
      return t(
        "That item was not found. It may have been removed.",
        "ያ እቃ አልተገኘም። ተሰርዞ ሊሆን ይችላል።",
        "Meeshaan sun hin argamne. Haqamee ta'uu danda'a.",
      );
    }
    if (error.status === 429) {
      return t(
        "Too many attempts. Please wait a moment and try again.",
        "በጣም ብዙ ሙከራዎች። እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።",
        "Yaalii baay'ee. Maaloo daqiiqaa muraasa booda irra deebi'ii yaalaa.",
      );
    }
    if (
      error.status === 400 ||
      error.status === 409 ||
      error.status === 422
    ) {
      return t(
        "The server could not complete that request. Check the values and try again.",
        "አገልጋዩ ጥያቄውን ማጠናቀቅ አልቻለም። እሴቶቹን ያረጋግጡ እና እንደገና ይሞክሩ።",
        "Sarvarichi gaaffii sana xumuruu hin dandeenye. Gatiiwwan mirkaneessaa irra deebi'ii yaalaa.",
      );
    }
  }

  return t(
    "Please check your connection and try again.",
    "እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    "Maaloo wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
  );
}
