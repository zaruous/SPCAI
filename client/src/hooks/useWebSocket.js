import { useEffect, useRef, useCallback, useState } from 'react';

const WS_URL = 'ws://localhost:5074';
const MAX_CHART_POINTS = 60; // 60포인트 = 5초 × 60 = 5분 분량

export function useWebSocket() {
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);

  // 설비 기준정보 (파라미터 순서·라벨·색상 포함)
  const [equipmentConfig, setEquipmentConfig] = useState(null);

  // 파라미터별 차트 데이터 (키는 서버 data_tick에서 동적으로 결정)
  const [chartData, setChartData] = useState({});

  // 현재 이상 이벤트 (감지 → AI 분석 완료 순서로 업데이트)
  const [currentEvent, setCurrentEvent] = useState(null);

  // 이벤트 히스토리 (최근 100건)
  const [eventHistory, setEventHistory] = useState([]);

  // 초기 데이터 로드 (REST API)
  useEffect(() => {
    fetch('http://localhost:5073/api/equipment/HTO-001')
      .then((res) => res.json())
      .then((data) => setEquipmentConfig(data))
      .catch((err) => console.error('[REST] 설비 기준정보 로드 실패:', err));

    fetch('http://localhost:5073/api/events')
      .then((res) => res.json())
      .then((data) => setEventHistory(data))
      .catch((err) => console.error('[REST] 이력 로드 실패:', err));
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      console.log('[WS] 연결됨');
      // 재연결 시 누락된 ai_analysis 메시지 보정
      fetch('http://localhost:5073/api/events')
        .then((res) => res.json())
        .then((data) => setEventHistory(data))
        .catch((err) => console.error('[REST] 재연결 이력 동기화 실패:', err));
    };

    ws.onclose = () => {
      setConnected(false);
      console.log('[WS] 연결 끊김, 3초 후 재연결...');
      setTimeout(connect, 3000);
    };

    ws.onerror = (err) => {
      console.error('[WS] 오류:', err);
    };

    ws.onmessage = (event) => {
      const { type, payload } = JSON.parse(event.data);

      if (type === 'data_tick') {
        const tick = {
          time: new Date(payload.timestamp).toLocaleTimeString('ko-KR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          timestamp: payload.timestamp,
          has_violation: payload.has_violation,
        };

        // 파라미터별 최신값 추가
        for (const [key, info] of Object.entries(payload.values)) {
          tick[key] = info.value;
          tick[`${key}_ucl`] = info.ucl;
          tick[`${key}_lcl`] = info.lcl;
          tick[`${key}_mean`] = info.mean;
        }

        setChartData((prev) => {
          const updated = {};
          for (const param of Object.keys(payload.values)) {
            const arr = [...(prev[param] ?? []), tick];
            updated[param] = arr.length > MAX_CHART_POINTS ? arr.slice(-MAX_CHART_POINTS) : arr;
          }
          return updated;
        });
      }

      if (type === 'anomaly_detected') {
        setCurrentEvent(payload);
        setEventHistory((h) => [payload, ...h].slice(0, 100));
      }

      if (type === 'ai_analysis') {
        setCurrentEvent((prev) =>
          prev?.event_id === payload.event_id ? payload : prev
        );
        setEventHistory((h) => h.map(e => e.event_id === payload.event_id ? payload : e));
      }

      if (type === 'feedback_updated') {
        setCurrentEvent((prev) =>
          prev?.event_id === payload.event_id ? payload : prev
        );
        setEventHistory((h) => h.map(e => e.event_id === payload.event_id ? payload : e));
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => wsRef.current?.close();
  }, [connect]);

  const dismissEvent = useCallback(() => setCurrentEvent(null), []);

  const selectEvent = useCallback((event) => {
    setCurrentEvent(event);
  }, []);

  const updateEventFeedback = useCallback(({ event_id, applied, comment }) => {
    const feedback = {
      applied,
      comment,
      recorded_at: new Date().toISOString(),
      action_completed_at: applied ? new Date().toISOString() : null,
    };
    setEventHistory((h) => h.map(e => e.event_id === event_id ? { ...e, feedback } : e));
    setCurrentEvent((prev) => (prev?.event_id === event_id ? { ...prev, feedback } : prev));
  }, []);

  return { connected, chartData, currentEvent, eventHistory, equipmentConfig, dismissEvent, selectEvent, updateEventFeedback };
}
