import { useState, useEffect } from "react";
import { formatRelative } from "date-fns";

export default function RelativeTime({ date }: { date: Date }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 30000); // 30s
    return () => clearInterval(interval);
  }, []);
  return <>{relativeTimeFromDates(date, now)}</>;
}

/**
 * Get language-sensitive relative time message from Dates.
 * @param relative  - the relative dateTime, generally is in the past or future
 * @param pivot     - the dateTime of reference, generally is the current time
 */
function relativeTimeFromDates(relative: Date, pivot = new Date()) {
  if (!relative) return "";
  return formatRelative(relative, pivot);
}
