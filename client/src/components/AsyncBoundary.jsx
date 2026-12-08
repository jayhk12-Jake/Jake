// 데이터 상태(불러오는 중 / 오류 / 성공)에 따라 알맞은 화면을 보여줍니다.
// 새로고침 중에는 이전 데이터를 그대로 보여줘서 화면이 깜빡이지 않게 합니다.
export default function AsyncBoundary({ state, children, loadingText = "불러오는 중…" }) {
  if (state.status === "loading" && state.data == null) {
    return (
      <div className="card loading-box" role="status">
        {loadingText}
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="card error-box" role="alert">
        <div>데이터를 불러오지 못했습니다: {state.error?.message || "알 수 없는 오류"}</div>
        <div className="error-actions">
          {state.reload && (
            <button type="button" className="btn" onClick={state.reload}>
              다시 시도
            </button>
          )}
          <a href="#status" className="btn btn-ghost">
            연결 상태 확인하기
          </a>
        </div>
      </div>
    );
  }
  return children(state.data);
}
