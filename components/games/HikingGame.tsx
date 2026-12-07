"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

const GOAL = 12;

export default function HikingGame() {
  const barRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<HTMLDivElement | null>(null);
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const marker = useRef(0);
  const dir = useRef(1);
  const zone = useRef({ center: 0.5, width: 0.22 });
  const [steps, setSteps] = useState(0);
  const [message, setMessage] = useState("초록 구간에서 Space 또는 클릭!");
  const [done, setDone] = useState(false);
  const [best, setBest] = useState(0);
  const doneRef = useRef(false);
  const stepsRef = useRef(0);

  useEffect(() => {
    setBest(readBest("hiking"));
  }, []);

  useEffect(() => {
    const paintZone = () => {
      const markerEl = markerRef.current;
      const zoneEl = zoneRef.current;
      if (!zoneEl) return;
      zoneEl.style.left = `${(zone.current.center - zone.current.width / 2) * 100}%`;
      zoneEl.style.width = `${zone.current.width * 100}%`;
      if (markerEl) markerEl.style.left = `${marker.current * 100}%`;
    };

    let raf = 0;
    let last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      if (!doneRef.current) {
        marker.current += dir.current * dt * (0.65 + stepsRef.current * 0.03);
        if (marker.current > 1) {
          marker.current = 1;
          dir.current = -1;
        }
        if (marker.current < 0) {
          marker.current = 0;
          dir.current = 1;
        }
        if (markerRef.current) markerRef.current.style.left = `${marker.current * 100}%`;
      }
      raf = requestAnimationFrame(loop);
    };
    paintZone();
    raf = requestAnimationFrame(loop);

    const onKey = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        step();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = () => {
    if (doneRef.current) return;
    const { center, width } = zone.current;
    const inside = Math.abs(marker.current - center) <= width / 2;
    if (inside) {
      stepsRef.current = Math.min(GOAL, stepsRef.current + 1);
      setSteps(stepsRef.current);
      zone.current = {
        center: 0.12 + Math.random() * 0.76,
        width: Math.max(0.09, width - 0.014),
      };
      if (zoneRef.current) {
        zoneRef.current.style.left = `${(zone.current.center - zone.current.width / 2) * 100}%`;
        zoneRef.current.style.width = `${zone.current.width * 100}%`;
      }
      if (stepsRef.current >= GOAL) {
        doneRef.current = true;
        setDone(true);
        setBest(saveBest("hiking", GOAL));
        setMessage("정상 등정! 🏔️");
      } else {
        setMessage(`${stepsRef.current} / ${GOAL} 지점`);
      }
    } else {
      stepsRef.current = Math.max(0, stepsRef.current - 1);
      setSteps(stepsRef.current);
      setMessage("발을 헛디뎠습니다…");
    }
  };

  const restart = () => {
    stepsRef.current = 0;
    doneRef.current = false;
    marker.current = 0;
    dir.current = 1;
    zone.current = { center: 0.5, width: 0.22 };
    setSteps(0);
    setDone(false);
    setMessage("초록 구간에서 Space 또는 클릭!");
    if (zoneRef.current) {
      zoneRef.current.style.left = "39%";
      zoneRef.current.style.width = "22%";
    }
  };

  const progress = Math.round((stepsRef.current / GOAL) * 100);

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>등정 <b>{steps}/{GOAL}</b></span>
        <span>고도 <b>{progress}%</b></span>
        <span>최고 <b>{best ? "정상" : "-"}</b></span>
      </div>
      <div className="mg-hike" style={{ width: 440, height: 240 }}>
        <div className="mg-hike-sky" />
        <div className="mg-hike-mountain" style={{ height: `${20 + progress}%` }} />
        <div ref={barRef} className="mg-hike-bar">
          <div ref={zoneRef} className="mg-hike-zone" style={{ left: "39%", width: "22%" }} />
          <div ref={markerRef} className="mg-hike-marker" style={{ left: "0%" }} />
        </div>
        {done && <div className="mg-hike-done">정상 등정! 🏔️</div>}
      </div>
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={done ? restart : step}>
        {done ? "다시 시작" : "발 디디기"}
      </button>
    </div>
  );
}
