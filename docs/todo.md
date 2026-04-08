# TODO

## 보류 / 추후 검토

- [ ] **LangGraph 도입 검토**
  - 현재 `aiAgent.js`의 RAG → LLM 단일 호출 구조는 PoC 단계에서 충분
  - 아래 요구가 생기면 그때 도입 고려:
    - 원인 불명확 시 추가 파라미터 조회 후 재분석
    - 에스컬레이션 판단을 별도 노드로 분리
    - Human-in-the-loop (사람 검토 후 다음 단계 진행)
  - 패키지: `@langchain/langgraph` (현재 Node.js 스택에 바로 추가 가능)
