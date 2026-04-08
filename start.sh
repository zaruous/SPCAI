#!/usr/bin/env bash
# SPC Dashboard PoC 통합 실행 스크립트

echo "─────────────────────────────────────────────"
echo "  SPC AI Dashboard - PoC"
echo "─────────────────────────────────────────────"

# .env 파일 없으면 example 복사
if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  echo "[init] server/.env 생성됨 (AI_MODE=mock)"
fi

echo "[서버] REST http://localhost:3001"
echo "[서버] WS   ws://localhost:3002"
echo "[클라] http://localhost:5173"
echo ""
echo "Ctrl+C 로 종료"
echo "─────────────────────────────────────────────"

# 서버와 클라이언트 동시 실행
(cd server && node src/index.js) &
SERVER_PID=$!

(cd client && npm run dev -- --host) &
CLIENT_PID=$!

trap "kill $SERVER_PID $CLIENT_PID 2>/dev/null; exit" SIGINT SIGTERM
wait
