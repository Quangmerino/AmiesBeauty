import { useEffect, useState } from 'react';

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function useClockMinutes(today: string) {
  const [clockMinutes, setClockMinutes] = useState(nowMinutes);
  useEffect(() => {
    const timer = window.setInterval(() => setClockMinutes(nowMinutes()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setClockMinutes(nowMinutes());
  }, [today]);

  return clockMinutes;
}
