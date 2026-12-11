"use client";

import { useEffect } from "react";

/** ?perf=1 로 접속했을 때만 느린 입력과 긴 작업을 콘솔에 남기는 진단용 프로브. */
export default function PerfProbe() {
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("perf")) return;

    const describe = (target: EventTarget | null | undefined) => {
      if (!(target instanceof Element)) return "?";
      const id = target.id ? `#${target.id}` : "";
      const cls =
        typeof target.className === "string" && target.className
          ? `.${target.className.trim().split(/\s+/).join(".")}`
          : "";
      return `${target.tagName.toLowerCase()}${id}${cls}`;
    };

    const events = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const duration = Math.round(entry.duration);
        if (duration < 60) continue;
        const target = (entry as PerformanceEntry & { target?: EventTarget | null }).target;
        console.log(`[perf] ${entry.name} ${duration}ms target=${describe(target)}`);
      }
    });
    try {
      events.observe({ type: "event", durationThreshold: 60, buffered: true } as PerformanceObserverInit);
    } catch {
      /* event 타이밍 미지원 */
    }

    let longTasks: PerformanceObserver | null = null;
    try {
      longTasks = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) console.log(`[perf] longtask ${Math.round(entry.duration)}ms`);
      });
      longTasks.observe({ type: "longtask", buffered: true });
    } catch {
      /* longtask 미지원 */
    }

    return () => {
      events.disconnect();
      longTasks?.disconnect();
    };
  }, []);

  return null;
}
