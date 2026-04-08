/**
 * 설비 기준정보 저장소
 * - equipment : 설비 마스터
 * - parameters: 파라미터별 측정 기준 (mean/sigma/UCL/LCL)
 *
 * 동일 DB 파일(spc_events.db) 공유, WAL 모드는 eventStore에서 이미 설정
 */

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../spc_events.db');

class EquipmentStore {
  constructor() {
    this.db = new Database(DB_PATH);
    this._init();
    this._seed();
    console.log('[EquipmentStore] 설비 기준정보 DB 준비 완료');
  }

  _init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS equipment (
        equipment_id TEXT PRIMARY KEY,
        name         TEXT NOT NULL,
        process      TEXT,
        created_at   TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS parameters (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id  TEXT NOT NULL REFERENCES equipment(equipment_id),
        param_key     TEXT NOT NULL,
        label         TEXT NOT NULL,
        unit          TEXT NOT NULL,
        mean          REAL NOT NULL,
        sigma         REAL NOT NULL,
        ucl           REAL NOT NULL,
        lcl           REAL NOT NULL,
        color         TEXT NOT NULL DEFAULT '#ffffff',
        display_order INTEGER NOT NULL DEFAULT 0,
        UNIQUE(equipment_id, param_key)
      );
    `);
  }

  // 최초 실행 시 HTO-001 기준정보 시드
  _seed() {
    const cnt = this.db.prepare('SELECT COUNT(*) as cnt FROM equipment').get().cnt;
    if (cnt > 0) return;

    const now = new Date().toISOString();

    this.db.prepare(
      'INSERT INTO equipment (equipment_id, name, process, created_at) VALUES (?, ?, ?, ?)'
    ).run('HTO-001', '열처리 오븐 #1 (Heat Treatment Oven)', '소둔(Annealing)', now);

    const insertParam = this.db.prepare(`
      INSERT INTO parameters
        (equipment_id, param_key, label, unit, mean, sigma, ucl, lcl, color, display_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedParams = [
      { key: 'temperature', label: '챔버 온도',   unit: '°C',    mean: 850,    sigma: 8,   ucl: 874,    lcl: 826,    color: '#ff801f', order: 0 },
      { key: 'pressure',    label: '챔버 압력',   unit: 'mbar',  mean: 1013,   sigma: 5,   ucl: 1028,   lcl: 998,    color: '#3b9eff', order: 1 },
      { key: 'flow_rate',   label: '냉각수 유량', unit: 'L/min', mean: 45.0,   sigma: 2.0, ucl: 51.0,   lcl: 39.0,   color: '#11ff99', order: 2 },
    ];

    for (const p of seedParams) {
      insertParam.run('HTO-001', p.key, p.label, p.unit, p.mean, p.sigma, p.ucl, p.lcl, p.color, p.order);
    }

    console.log('[EquipmentStore] 초기 설비 기준정보 시드 완료 (HTO-001)');
  }

  // 설비 단건 조회 (파라미터 포함)
  getEquipment(equipment_id) {
    const eq = this.db.prepare('SELECT * FROM equipment WHERE equipment_id = ?').get(equipment_id);
    if (!eq) return null;
    eq.parameters = this.getParameters(equipment_id);
    return eq;
  }

  // 파라미터 목록 조회
  getParameters(equipment_id) {
    return this.db
      .prepare('SELECT * FROM parameters WHERE equipment_id = ? ORDER BY display_order')
      .all(equipment_id);
  }

  // 전체 설비 목록 (파라미터 포함)
  getAllEquipment() {
    return this.db
      .prepare('SELECT * FROM equipment ORDER BY equipment_id')
      .all()
      .map(eq => this.getEquipment(eq.equipment_id));
  }

  // 파라미터 기준값 수정
  updateParameter(equipment_id, param_key, fields) {
    const allowed = ['label', 'unit', 'mean', 'sigma', 'ucl', 'lcl', 'color'];
    const updates = Object.entries(fields)
      .filter(([k]) => allowed.includes(k))
      .map(([k, v]) => `${k} = ?`);

    if (updates.length === 0) return null;

    const values = Object.entries(fields)
      .filter(([k]) => allowed.includes(k))
      .map(([, v]) => v);

    this.db.prepare(
      `UPDATE parameters SET ${updates.join(', ')} WHERE equipment_id = ? AND param_key = ?`
    ).run(...values, equipment_id, param_key);

    return this.getEquipment(equipment_id);
  }
}

module.exports = new EquipmentStore();
