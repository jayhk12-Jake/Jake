import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY } from "../glossary.js";

// 화면의 전문 용어에 설명을 붙이는 컴포넌트.
//   <Term k="cpi">소비자물가</Term>  → "소비자물가 ⓘ" 로 보이고, ⓘ(또는 글자)를 누르면 설명이 뜹니다.
// children을 생략하면 용어 사전의 이름(term)을 그대로 보여줍니다.
export default function Term({ k, children }) {
  const entry = GLOSSARY[k];
  const [pos, setPos] = useState(null); // 열려 있으면 설명 상자의 화면 좌표, 닫혀 있으면 null
  const open = pos != null;
  const wrapRef = useRef(null);
  const popId = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) close();
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // 상자는 화면에 고정되어 뜨므로, 화면을 스크롤하거나 크기가 바뀌면 닫습니다.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!entry) {
    // 사전에 없는 키를 쓰면 글자만 보여줍니다(개발 중 실수를 알 수 있게 콘솔에 남김).
    if (import.meta.env.DEV) console.warn(`용어 사전에 없는 키: ${k}`);
    return <>{children}</>;
  }

  const toggle = (e) => {
    e.stopPropagation();
    if (open) return setPos(null);
    // 설명 상자를 용어 바로 아래에 띄우되, 화면 좌우 끝을 넘지 않게 위치를 맞춥니다.
    // (표처럼 옆으로 스크롤되는 영역 안에서도 잘리지 않도록 화면 기준 고정 위치를 씁니다.)
    const rect = wrapRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(320, vw - 24);
    const left = Math.max(12, Math.min(rect.left, vw - width - 12));
    const below = rect.bottom + 6;
    const openUp = below + 180 > window.innerHeight && rect.top > 200; // 아래 공간이 부족하면 위로
    setPos({ left, width, top: openUp ? null : below, bottom: openUp ? window.innerHeight - rect.top + 6 : null });
  };

  return (
    <span className="term" ref={wrapRef}>
      <button
        type="button"
        className="term-trigger"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={popId}
        title="눌러서 용어 설명 보기"
      >
        {children ?? entry.term}
        <span className="term-icon" aria-hidden="true">
          i
        </span>
      </button>
      {open && (
        <span
          id={popId}
          role="tooltip"
          className="term-pop"
          style={{
            left: pos.left,
            width: pos.width,
            top: pos.top ?? "auto",
            bottom: pos.bottom ?? "auto",
          }}
        >
          <strong>{entry.term}</strong>
          <span>{entry.desc}</span>
        </span>
      )}
    </span>
  );
}
