/**
 * Safe parameterized bridge to the real SQLite database inside
 * AI_Healthcare_Intelligence/database/healthcare_intelligence.db using Python 3 stdlib sqlite3.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';

const PY_DIR = path.resolve(process.cwd(), 'AI_Healthcare_Intelligence');

function runPyJson<T = unknown>(script: string, payload: Record<string, unknown> = {}): T {
  const proc = spawnSync('python3', ['-c', script], {
    input: JSON.stringify(payload),
    encoding: 'utf-8',
    maxBuffer: 10 * 1024 * 1024,
    cwd: process.cwd(),
  });
  if (proc.error) throw proc.error;
  if (proc.status !== 0) {
    throw new Error(proc.stderr || `Python sqlite bridge exited with ${proc.status}`);
  }
  return JSON.parse(proc.stdout || 'null') as T;
}

const INIT_PREFIX = `
import json, sys
sys.path.insert(0, ${JSON.stringify(PY_DIR)})
import database.db_connection as db
payload = json.loads(sys.stdin.read() or '{}')
`;

export function initSqliteDb(): void {
  runPyJson(`${INIT_PREFIX}
db.init_database(seed_if_empty=True)
print(json.dumps(db.get_table_counts()))
`);
}

export function getTableCounts(): Record<string, number> {
  return runPyJson<Record<string, number>>(`${INIT_PREFIX}
print(json.dumps(db.get_table_counts()))
`);
}

export function getLocations(): Array<Record<string, unknown>> {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_locations()))
`);
}

export function upsertLocation(loc: { name: string; state: string; latitude: number; longitude: number; population: number }): void {
  runPyJson(`${INIT_PREFIX}
db.upsert_location(payload['name'], payload['state'], payload['latitude'], payload['longitude'], payload['population'])
print(json.dumps({'ok': True}))
`, loc);
}

export function deleteLocation(name: string): void {
  runPyJson(`${INIT_PREFIX}
db.delete_location(payload['name'])
print(json.dumps({'ok': True}))
`, { name });
}

export function getWeatherRecords(location?: string): Array<Record<string, unknown>> {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_weather_records(payload.get('location'))))
`, { location: location || null });
}

export function insertWeatherRecord(row: Record<string, unknown>): void {
  runPyJson(`${INIT_PREFIX}
db.insert_weather_record(
    payload['location_name'], payload['record_date'], int(payload['year']), int(payload['month']),
    float(payload['temperature']), float(payload['humidity']), float(payload['rainfall']),
    payload.get('weather_condition', 'Partly Cloudy'), payload.get('source', 'open_meteo_api')
)
print(json.dumps({'ok': True}))
`, row);
}

export function getDiseaseRecords(filter: {
  location?: string;
  disease?: string;
  startDate?: string;
  endDate?: string;
} = {}): Array<Record<string, unknown>> {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_disease_records(
    location_name=payload.get('location'),
    disease=payload.get('disease'),
    start_date=payload.get('startDate'),
    end_date=payload.get('endDate')
)))
`, filter);
}

export function insertDiseaseRecord(rec: Record<string, unknown>): number {
  const res = runPyJson<{ id: number }>(`${INIT_PREFIX}
rid = db.insert_disease_record(payload)
print(json.dumps({'id': rid}))
`, rec);
  return res.id;
}

export function insertDiseaseRecordsBulk(records: Array<Record<string, unknown>>): number {
  const res = runPyJson<{ count: number }>(`${INIT_PREFIX}
count = 0
for r in payload['records']:
    db.insert_disease_record(r)
    count += 1
print(json.dumps({'count': count}))
`, { records });
  return res.count;
}

export function updateDiseaseRecord(id: number, cases: number, risk_level: string): void {
  runPyJson(`${INIT_PREFIX}
db.update_disease_record(payload['id'], payload['cases'], payload['risk_level'])
print(json.dumps({'ok': True}))
`, { id, cases, risk_level });
}

export function deleteDiseaseRecord(id: number): void {
  runPyJson(`${INIT_PREFIX}
db.delete_disease_record(payload['id'])
print(json.dumps({'ok': True}))
`, { id });
}

export function savePrediction(rec: Record<string, unknown>): number {
  const res = runPyJson<{ id: number }>(`${INIT_PREFIX}
pid = db.save_prediction(payload)
print(json.dumps({'id': pid}))
`, rec);
  return res.id;
}

export function getPredictions(location?: string, limit = 50): Array<Record<string, unknown>> {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_predictions(payload.get('location'), int(payload.get('limit', 50)))))
`, { location: location || null, limit });
}

export function deletePrediction(id: number): void {
  runPyJson(`${INIT_PREFIX}
db.delete_prediction(payload['id'])
print(json.dumps({'ok': True}))
`, { id });
}

export function getHospitalResources(location: string): Record<string, unknown> | null {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_hospital_resources(payload['location'])))
`, { location });
}

export function updateHospitalResources(location: string, data: Record<string, unknown>): void {
  runPyJson(`${INIT_PREFIX}
db.update_hospital_resources(payload['location'], payload['data'])
print(json.dumps({'ok': True}))
`, { location, data });
}

export function saveResourceRequirement(req: Record<string, unknown>): void {
  runPyJson(`${INIT_PREFIX}
db.save_resource_requirement(payload)
print(json.dumps({'ok': True}))
`, req);
}

export function getAlerts(filter: { location?: string; level?: string; includeResolved?: boolean } = {}): Array<Record<string, unknown>> {
  return runPyJson(`${INIT_PREFIX}
print(json.dumps(db.get_alerts(
    location_name=payload.get('location'),
    level=payload.get('level'),
    include_resolved=bool(payload.get('includeResolved', True))
)))
`, filter);
}

export function replaceActiveAlerts(location: string, disease: string, alerts: Array<Record<string, unknown>>): void {
  runPyJson(`${INIT_PREFIX}
db.clear_active_alerts_for_context(payload['location'], payload['disease'])
for a in payload['alerts']:
    db.insert_alert(a)
print(json.dumps({'ok': True}))
`, { location, disease, alerts });
}

export function setAlertResolved(id: number, resolved: boolean): void {
  runPyJson(`${INIT_PREFIX}
db.set_alert_resolved(payload['id'], bool(payload['resolved']))
print(json.dumps({'ok': True}))
`, { id, resolved });
}

export function deleteAlert(id: number): void {
  runPyJson(`${INIT_PREFIX}
db.delete_alert(payload['id'])
print(json.dumps({'ok': True}))
`, { id });
}
