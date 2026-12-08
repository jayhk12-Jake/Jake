// 탭 안의 한 구역. title 오른쪽에 actions(예: 새로고침 버튼)를 둘 수 있습니다.
export default function Section({ title, desc, actions, children }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">{title}</h2>
        {actions && <div className="section-actions">{actions}</div>}
      </div>
      {desc && <p className="section-desc">{desc}</p>}
      {children}
    </section>
  );
}
