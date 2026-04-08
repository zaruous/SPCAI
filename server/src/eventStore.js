const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../spc_events.db');
const MAX_EVENTS = 100;

class EventStore {
  constructor() {
    this.db = new Database(DB_PATH);
    this.db.pragma('journal_mode = WAL');
    this._init();
    this._correctAnalyzing();
    console.log('[EventStore] SQLite DB 연결됨:', DB_PATH);
  }

  _init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS events (
        event_id          TEXT PRIMARY KEY,
        timestamp         TEXT NOT NULL,
        equipment_id      TEXT,
        equipment_name    TEXT,
        parameter_key     TEXT,
        parameter_label   TEXT,
        value             REAL,
        unit              TEXT,
        ucl               REAL,
        lcl               REAL,
        mean              REAL,
        violations        TEXT,
        ai_status         TEXT DEFAULT 'analyzing',
        analysis          TEXT,
        feedback_applied  INTEGER,
        feedback_comment  TEXT,
        feedback_recorded_at  TEXT,
        action_completed_at   TEXT,
        created_at        TEXT NOT NULL
      )
    `);
  }

  // 서버 재시작 시 analyzing 상태 보정
  _correctAnalyzing() {
    const placeholder = JSON.stringify({
      summary: '서버 재시작으로 분석이 중단되었습니다. 필요 시 시나리오를 다시 트리거하여 재분석하세요.',
      root_cause: { primary: '분석 중단 (서버 재시작)', secondary: null },
      actions: [{ priority: 1, action: '시나리오를 다시 트리거하여 AI 분석을 재실행하세요.', target: '시나리오 컨트롤' }],
      escalate: false,
      confidence: 0,
    });

    const stmt = this.db.prepare(
      `UPDATE events SET ai_status = 'done', analysis = COALESCE(analysis, ?) WHERE ai_status = 'analyzing'`
    );
    const info = stmt.run(placeholder);
    if (info.changes > 0) {
      console.log(`[EventStore] analyzing 상태 ${info.changes}건 보정 완료`);
    }
  }

  _rowToEvent(row) {
    if (!row) return null;
    return {
      event_id:        row.event_id,
      timestamp:       row.timestamp,
      equipment_id:    row.equipment_id,
      equipment_name:  row.equipment_name,
      parameter_key:   row.parameter_key,
      parameter_label: row.parameter_label,
      value:           row.value,
      unit:            row.unit,
      ucl:             row.ucl,
      lcl:             row.lcl,
      mean:            row.mean,
      violations:      row.violations ? JSON.parse(row.violations) : [],
      ai_status:       row.ai_status,
      analysis:        row.analysis ? JSON.parse(row.analysis) : null,
      feedback:        row.feedback_recorded_at ? {
        applied:             row.feedback_applied === 1,
        comment:             row.feedback_comment || null,
        recorded_at:         row.feedback_recorded_at,
        action_completed_at: row.action_completed_at || null,
      } : null,
      created_at: row.created_at,
    };
  }

  addAnomaly(anomaly) {
    this.db.prepare(`
      INSERT INTO events
        (event_id, timestamp, equipment_id, equipment_name, parameter_key,
         parameter_label, value, unit, ucl, lcl, mean, violations, ai_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'analyzing', ?)
    `).run(
      anomaly.event_id, anomaly.timestamp,
      anomaly.equipment_id, anomaly.equipment_name,
      anomaly.parameter_key, anomaly.parameter_label,
      anomaly.value, anomaly.unit,
      anomaly.ucl, anomaly.lcl, anomaly.mean,
      JSON.stringify(anomaly.violations),
      new Date().toISOString()
    );

    // MAX_EVENTS 초과 시 오래된 항목 정리
    this.db.prepare(`
      DELETE FROM events WHERE event_id NOT IN (
        SELECT event_id FROM events ORDER BY created_at DESC LIMIT ?
      )
    `).run(MAX_EVENTS);

    return this._rowToEvent(
      this.db.prepare('SELECT * FROM events WHERE event_id = ?').get(anomaly.event_id)
    );
  }

  updateAnalysis(event_id, analysis) {
    this.db.prepare(
      `UPDATE events SET ai_status = 'done', analysis = ? WHERE event_id = ?`
    ).run(JSON.stringify(analysis), event_id);

    return this._rowToEvent(
      this.db.prepare('SELECT * FROM events WHERE event_id = ?').get(event_id)
    );
  }

  updateFeedback(event_id, feedback) {
    const action_completed_at = feedback.applied
      ? (feedback.action_completed_at || new Date().toISOString())
      : null;

    this.db.prepare(`
      UPDATE events
      SET feedback_applied = ?, feedback_comment = ?,
          feedback_recorded_at = ?, action_completed_at = ?
      WHERE event_id = ?
    `).run(
      feedback.applied ? 1 : 0,
      feedback.comment || null,
      feedback.recorded_at,
      action_completed_at,
      event_id
    );

    return this._rowToEvent(
      this.db.prepare('SELECT * FROM events WHERE event_id = ?').get(event_id)
    );
  }

  getAll() {
    return this.db
      .prepare('SELECT * FROM events ORDER BY created_at DESC')
      .all()
      .map(row => this._rowToEvent(row));
  }
}

module.exports = new EventStore();
