import { useEffect, useState } from "react";
import { localDateKey } from "../services/workspace";

/** One midnight timer; refresh after returning to a sleeping/backgrounded tab. */
export function useLocalDay() {
  const [day, setDay] = useState(() => localDateKey());
  useEffect(() => {
    const refresh = () => setDay(localDateKey());
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 100);
    const timer = window.setTimeout(refresh, tomorrow.getTime() - Date.now());
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [day]);
  return day;
}
