import { useMemo, useState } from "react";
import Section from "../components/Section.jsx";
import { GLOSSARY, GLOSSARY_CATEGORIES } from "../glossary.js";

// 대시보드에 나오는 모든 용어를 한곳에서 찾아볼 수 있는 사전.
// 용어를 추가하려면 client/src/glossary.js 에 한 줄 넣으면 여기와 ⓘ 설명에 함께 나타납니다.
export default function GlossaryTab() {
  const [q, setQ] = useState("");

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const entries = Object.entries(GLOSSARY).filter(
      ([, e]) => !needle || e.term.toLowerCase().includes(needle) || e.desc.toLowerCase().includes(needle)
    );
    return GLOSSARY_CATEGORIES.map((cat) => ({
      cat,
      items: entries.filter(([, e]) => e.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [q]);

  return (
    <Section
      title="용어 사전"
      desc="대시보드에 나오는 용어를 쉬운 말로 풀었습니다. 화면 곳곳의 ⓘ를 눌러도 같은 설명이 나옵니다."
    >
      <div className="add-form">
        <label htmlFor="glossary-search" className="sr-only">
          용어 검색
        </label>
        <input
          id="glossary-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="찾을 용어 (예: 금리, ETF, 공시)"
        />
      </div>
      {groups.length === 0 && <p className="muted">"{q}"에 해당하는 용어가 없습니다.</p>}
      {groups.map((g) => (
        <div key={g.cat} className="glossary-group">
          <h3 className="glossary-cat">{g.cat}</h3>
          <dl className="glossary-list">
            {g.items.map(([k, e]) => (
              <div key={k} className="card glossary-item">
                <dt>{e.term}</dt>
                <dd>{e.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </Section>
  );
}
