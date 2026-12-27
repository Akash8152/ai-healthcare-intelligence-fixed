import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { createServer as createViteServer } from 'vite';
import {
  computeRiskFromCases,
  DiseaseSample,
  EnsembleBundle,
  getSeasonFromMonth,
  runEnsemblePrediction,
  trainRandomForestBundle,
} from './server/randomForest.ts';
import * as db from './server/sqliteBridge.ts';

const PORT = Number(process.env.PORT || 3000);
const PY_PROJECT_DIR = path.resolve(process.cwd(), 'AI_Healthcare_Intelligence');

const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  Mysuru: { lat: 12.2958, lon: 76.6394 },
  Bengaluru: { lat: 12.9716, lon: 77.5946 },
  Chennai: { lat: 13.0827, lon: 80.2707 },
  Mumbai: { lat: 19.076, lon: 72.8777 },
  Delhi: { lat: 28.6139, lon: 77.209 },
  Hyderabad: { lat: 17.385, lon: 78.4867 },
};

const WMO_CODES: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Rime Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Light Snow',
  80: 'Light Showers',
  81: 'Moderate Showers',
  82: 'Heavy Showers',
  95: 'Thunderstorm',
};

// Initialize SQLite database & train initial Random Forest ensemble from real DB rows
db.initSqliteDb();
let modelBundle: EnsembleBundle | null = null;

function ensureModel(forceRetrain = false): EnsembleBundle {
  if (!modelBundle || forceRetrain) {
    const rows = db.getDiseaseRecords() as unknown as DiseaseSample[];
    modelBundle = trainRandomForestBundle(rows, { nEstimators: 70, maxDepth: 11, testRatio: 0.25, seed: 42 });
  }
  return modelBundle;
}
ensureModel();

function classifyStock(required: number, available: number): string {
  if (available <= 0 || required > available) return 'Critical Shortage';
  if (available < required * 1.2) return 'Low Stock';
  return 'Sufficient';
}

function calcResources(payload: {
  location_name: string;
  disease: string;
  predicted_cases: number;
  total_population: number;
  available_beds: number;
  available_ventilators: number;
  available_medicines: number;
  available_supplies: number;
  hospitalization_rate: number;
  critical_care_rate: number;
  medicine_per_patient: number;
  supplies_per_patient: number;
}) {
  const cases = Math.max(0, Number(payload.predicted_cases) || 0);
  const pop = Math.max(1, Number(payload.total_population) || 1);
  const required_beds = Math.ceil(cases * Number(payload.hospitalization_rate));
  const required_ventilators = Math.ceil(cases * Number(payload.critical_care_rate));
  const required_medicines = Math.ceil(cases * Number(payload.medicine_per_patient));
  const required_supplies = Math.ceil(cases * Number(payload.supplies_per_patient));
  return {
    location_name: payload.location_name,
    disease: payload.disease,
    predicted_cases: Math.round(cases * 10) / 10,
    total_population: pop,
    required_beds,
    available_beds: Number(payload.available_beds),
    bed_gap: Number(payload.available_beds) - required_beds,
    bed_status: classifyStock(required_beds, Number(payload.available_beds)),
    required_ventilators,
    available_ventilators: Number(payload.available_ventilators),
    ventilator_gap: Number(payload.available_ventilators) - required_ventilators,
    ventilator_status: classifyStock(required_ventilators, Number(payload.available_ventilators)),
    required_medicines,
    available_medicines: Number(payload.available_medicines),
    medicine_gap: Number(payload.available_medicines) - required_medicines,
    medicine_status: classifyStock(required_medicines, Number(payload.available_medicines)),
    required_supplies,
    available_supplies: Number(payload.available_supplies),
    supplies_gap: Number(payload.available_supplies) - required_supplies,
    supplies_status: classifyStock(required_supplies, Number(payload.available_supplies)),
    beds_per_1000: Math.round((Number(payload.available_beds) / pop) * 100000) / 100,
    ventilators_per_1000: Math.round((Number(payload.available_ventilators) / pop) * 100000) / 100,
  };
}

function buildAlerts(
  location_name: string,
  disease: string,
  predicted_risk: string,
  predicted_cases: number,
  historical_cases: number,
  resources: ReturnType<typeof calcResources>
) {
  const alerts: Array<Record<string, unknown>> = [];
  if (predicted_risk === 'HIGH RISK') {
    alerts.push({
      location_name,
      disease,
      alert_type: 'Disease Risk',
      alert_level: 'RED',
      title: `High ${disease} Risk Predicted`,
      message: `Random Forest Classifier predicts HIGH RISK (${Math.round(predicted_cases)} projected cases) in ${location_name}.`,
      metric_value: predicted_cases,
      threshold_value: historical_cases,
    });
  } else if (predicted_risk === 'MEDIUM RISK') {
    alerts.push({
      location_name,
      disease,
      alert_type: 'Disease Risk',
      alert_level: 'YELLOW',
      title: `Elevated ${disease} Risk`,
      message: `Moderate transmission risk predicted for ${disease} in ${location_name} (${Math.round(predicted_cases)} cases).`,
      metric_value: predicted_cases,
      threshold_value: historical_cases,
    });
  } else {
    alerts.push({
      location_name,
      disease,
      alert_type: 'Disease Risk',
      alert_level: 'GREEN',
      title: `Normal ${disease} Risk`,
      message: `Projected ${disease} cases (${Math.round(predicted_cases)}) remain in LOW RISK range.`,
      metric_value: predicted_cases,
      threshold_value: historical_cases,
    });
  }

  if (historical_cases > 0) {
    const pct = ((predicted_cases - historical_cases) / historical_cases) * 100;
    if (pct >= 35) {
      alerts.push({
        location_name,
        disease,
        alert_type: 'Case Surge',
        alert_level: 'RED',
        title: `Critical Surge (+${pct.toFixed(1)}%)`,
        message: `Projected cases exceed prior baseline (${Math.round(historical_cases)}) by ${pct.toFixed(1)}%.`,
        metric_value: Math.round(pct * 10) / 10,
        threshold_value: 35,
      });
    } else if (pct >= 15) {
      alerts.push({
        location_name,
        disease,
        alert_type: 'Case Surge',
        alert_level: 'YELLOW',
        title: `Upward Case Trend (+${pct.toFixed(1)}%)`,
        message: `Projected load is ${pct.toFixed(1)}% higher than previous month.`,
        metric_value: Math.round(pct * 10) / 10,
        threshold_value: 15,
      });
    }
  }

  const checks: Array<[string, number, number, string]> = [
    ['Hospital Beds', resources.required_beds, resources.available_beds, resources.bed_status],
    ['Ventilators', resources.required_ventilators, resources.available_ventilators, resources.ventilator_status],
    ['Medicine Stock', resources.required_medicines, resources.available_medicines, resources.medicine_status],
  ];
  for (const [label, req, avail, status] of checks) {
    if (status === 'Critical Shortage') {
      alerts.push({
        location_name,
        disease,
        alert_type: label,
        alert_level: 'RED',
        title: `Critical ${label} Shortage`,
        message: `Required ${label.toLowerCase()} (${req.toLocaleString()}) exceed available stock (${avail.toLocaleString()}).`,
        metric_value: req,
        threshold_value: avail,
      });
    } else if (status === 'Low Stock') {
      alerts.push({
        location_name,
        disease,
        alert_type: label,
        alert_level: 'YELLOW',
        title: `Low ${label} Buffer`,
        message: `Available ${label.toLowerCase()} (${avail.toLocaleString()}) fall below 20% safety buffer above demand (${req.toLocaleString()}).`,
        metric_value: req,
        threshold_value: avail,
      });
    }
  }
  return alerts;
}

async function fetchWeather(city: string) {
  let lat: number | null = null;
  let lon: number | null = null;
  let resolvedName = city;

  if (city in CITY_COORDS) {
    lat = CITY_COORDS[city].lat;
    lon = CITY_COORDS[city].lon;
  } else {
    try {
      const geoResp = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (geoResp.ok) {
        const geo = (await geoResp.json()) as { results?: Array<{ name: string; latitude: number; longitude: number }> };
        if (geo.results?.[0]) {
          resolvedName = geo.results[0].name;
          lat = geo.results[0].latitude;
          lon = geo.results[0].longitude;
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (lat !== null && lon !== null) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean,weather_code&timezone=auto&forecast_days=7`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (resp.ok) {
        const data = (await resp.json()) as {
          current: { temperature_2m: number; relative_humidity_2m: number; precipitation: number; weather_code: number };
          daily: {
            time: string[];
            temperature_2m_max: number[];
            temperature_2m_min: number[];
            precipitation_sum: number[];
            relative_humidity_2m_mean: number[];
            weather_code: number[];
          };
        };
        const forecast = data.daily.time.map((d, i) => ({
          date: d,
          temp_max: Math.round(data.daily.temperature_2m_max[i] * 10) / 10,
          temp_min: Math.round(data.daily.temperature_2m_min[i] * 10) / 10,
          humidity: Math.round(data.daily.relative_humidity_2m_mean[i] * 10) / 10,
          rainfall: Math.round(data.daily.precipitation_sum[i] * 10) / 10,
          condition: WMO_CODES[data.daily.weather_code[i]] || 'Variable',
        }));
        return {
          city: resolvedName,
          latitude: lat,
          longitude: lon,
          temperature: Math.round(data.current.temperature_2m * 10) / 10,
          humidity: Math.round(data.current.relative_humidity_2m * 10) / 10,
          rainfall: Math.round((data.current.precipitation || 0) * 10) / 10,
          condition: WMO_CODES[data.current.weather_code] || 'Clear Sky',
          forecast,
          is_live: true,
          source_label: 'Live Open-Meteo API',
          error: null,
        };
      }
    } catch {
      // Fallback below
    }
  }

  // Clearly labeled sample fallback from SQLite
  const rows = db.getWeatherRecords(city in CITY_COORDS ? city : 'Mysuru') as Array<{
    temperature: number;
    humidity: number;
    rainfall: number;
    weather_condition: string;
  }>;
  const latest = rows[rows.length - 1] || { temperature: 26.4, humidity: 70, rainfall: 18, weather_condition: 'Partly Cloudy' };
  const coords = CITY_COORDS[city] || CITY_COORDS.Mysuru;
  const today = new Date();
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getTime() + i * 86400000);
    return {
      date: d.toISOString().slice(0, 10),
      temp_max: Math.round((latest.temperature + 3.1 + ((i % 3) - 1) * 0.8) * 10) / 10,
      temp_min: Math.round((latest.temperature - 3.5 + ((i % 3) - 1) * 0.7) * 10) / 10,
      humidity: Math.round(Math.min(95, Math.max(35, latest.humidity + ((i % 2) - 0.5) * 4)) * 10) / 10,
      rainfall: Math.round(Math.max(0, latest.rainfall / 28 + (i % 4) * 1.2) * 10) / 10,
      condition: latest.weather_condition,
    };
  });
  return {
    city,
    latitude: coords.lat,
    longitude: coords.lon,
    temperature: latest.temperature,
    humidity: latest.humidity,
    rainfall: latest.rainfall,
    condition: latest.weather_condition,
    forecast,
    is_live: false,
    source_label: 'Sample Demonstration Data (Offline Fallback — NOT Live Weather)',
    error: 'Open-Meteo API could not be reached from this environment.',
  };
}

function listProjectFiles(dir: string, base = dir): Array<{ path: string; size: number; ext: string }> {
  const results: Array<{ path: string; size: number; ext: string }> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__pycache__' || entry.name.endsWith('.pyc') || entry.name.endsWith('.db')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listProjectFiles(full, base));
    } else {
      const stat = fs.statSync(full);
      results.push({
        path: path.relative(base, full).replace(/\\/g, '/'),
        size: stat.size,
        ext: path.extname(entry.name),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const parseLine = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
}

async function start() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/overview', async (req, res) => {
    try {
      const location = String(req.query.location || 'Mysuru');
      const disease = String(req.query.disease || 'Dengue');
      const weather = await fetchWeather(location);
      const weatherHistory = db.getWeatherRecords(location);
      const diseaseHistory = db.getDiseaseRecords({ location, disease }) as unknown as DiseaseSample[];
      const allLocDisease = db.getDiseaseRecords({ location }) as unknown as DiseaseSample[];
      const latest = diseaseHistory[diseaseHistory.length - 1];
      const prev3m =
        diseaseHistory.length > 0
          ? diseaseHistory.slice(-3).reduce((a, b) => a + b.cases, 0) / Math.min(3, diseaseHistory.length)
          : 105;

      const bundle = ensureModel();
      const prediction = runEnsemblePrediction(bundle, {
        temperature: weather.temperature,
        rainfall: weather.rainfall,
        humidity: weather.humidity,
        month: new Date().getMonth() + 1,
        disease,
        historical_cases: latest?.cases ?? 110,
        previous_trend: Math.round(prev3m * 10) / 10,
      });

      const resCfg = (db.getHospitalResources(location) || {
        total_population: 1250000,
        available_beds: 1450,
        available_ventilators: 92,
        available_medicines: 18000,
        available_supplies: 6200,
        hospitalization_rate: 0.22,
        critical_care_rate: 0.06,
        medicine_per_patient: 14,
        supplies_per_patient: 4.5,
      }) as Record<string, number>;

      const resources = calcResources({
        location_name: location,
        disease,
        predicted_cases: prediction.predicted_cases,
        total_population: resCfg.total_population,
        available_beds: resCfg.available_beds,
        available_ventilators: resCfg.available_ventilators,
        available_medicines: resCfg.available_medicines,
        available_supplies: resCfg.available_supplies ?? 6200,
        hospitalization_rate: resCfg.hospitalization_rate,
        critical_care_rate: resCfg.critical_care_rate,
        medicine_per_patient: resCfg.medicine_per_patient,
        supplies_per_patient: resCfg.supplies_per_patient ?? 4.5,
      });

      const generatedAlerts = buildAlerts(
        location,
        disease,
        prediction.predicted_risk,
        prediction.predicted_cases,
        latest?.cases ?? 110,
        resources
      );
      db.replaceActiveAlerts(location, disease, generatedAlerts);
      const alerts = db.getAlerts({ location, includeResolved: false });

      const riskCounts = { 'LOW RISK': 0, 'MEDIUM RISK': 0, 'HIGH RISK': 0 };
      for (const r of allLocDisease) {
        if (r.risk_level in riskCounts) riskCounts[r.risk_level as keyof typeof riskCounts] += 1;
      }

      res.json({
        location,
        disease,
        weather,
        weatherHistory,
        diseaseHistory,
        riskDistribution: Object.entries(riskCounts).map(([name, value]) => ({ name, value })),
        prediction,
        resources,
        resourceConfig: resCfg,
        alerts,
        locations: db.getLocations(),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/weather', async (req, res) => {
    try {
      const city = String(req.query.city || 'Mysuru').trim() || 'Mysuru';
      const data = await fetchWeather(city);
      const history = db.getWeatherRecords(city in CITY_COORDS ? city : 'Mysuru');
      res.json({ ...data, history });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/predict', (req, res) => {
    try {
      const { location_name, disease, month, temperature, rainfall, humidity, historical_cases, previous_trend } = req.body;
      const bundle = ensureModel();
      const pred = runEnsemblePrediction(bundle, {
        disease: String(disease || 'Dengue'),
        month: Number(month || new Date().getMonth() + 1),
        temperature: Number(temperature),
        rainfall: Number(rainfall),
        humidity: Number(humidity),
        historical_cases: Number(historical_cases),
        previous_trend: Number(previous_trend),
      });
      const id = db.savePrediction({
        location_name: String(location_name || 'Mysuru'),
        disease: pred.disease,
        forecast_month: pred.month,
        season: pred.season,
        temperature: Number(temperature),
        humidity: Number(humidity),
        rainfall: Number(rainfall),
        historical_cases: Number(historical_cases),
        previous_trend: Number(previous_trend),
        predicted_risk: pred.predicted_risk,
        risk_confidence: pred.risk_confidence,
        predicted_cases: pred.predicted_cases,
        model_version: 'RandomForest_v1',
        data_source: pred.model_origin,
      });

      const resCfg = db.getHospitalResources(String(location_name || 'Mysuru')) as Record<string, number> | null;
      if (resCfg) {
        const resources = calcResources({
          location_name: String(location_name || 'Mysuru'),
          disease: pred.disease,
          predicted_cases: pred.predicted_cases,
          total_population: resCfg.total_population,
          available_beds: resCfg.available_beds,
          available_ventilators: resCfg.available_ventilators,
          available_medicines: resCfg.available_medicines,
          available_supplies: resCfg.available_supplies ?? 5000,
          hospitalization_rate: resCfg.hospitalization_rate,
          critical_care_rate: resCfg.critical_care_rate,
          medicine_per_patient: resCfg.medicine_per_patient,
          supplies_per_patient: resCfg.supplies_per_patient ?? 4.5,
        });
        db.saveResourceRequirement(resources);
        db.replaceActiveAlerts(
          String(location_name || 'Mysuru'),
          pred.disease,
          buildAlerts(String(location_name || 'Mysuru'), pred.disease, pred.predicted_risk, pred.predicted_cases, Number(historical_cases), resources)
        );
      }
      res.json({ id, prediction: pred, history: db.getPredictions(String(location_name || 'Mysuru'), 15) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/predictions', (req, res) => {
    try {
      const location = req.query.location ? String(req.query.location) : undefined;
      res.json({ rows: db.getPredictions(location, 50) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/metrics', (_req, res) => {
    try {
      res.json(ensureModel().metrics);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/retrain', (req, res) => {
    try {
      const nEstimators = Math.min(120, Math.max(20, Number(req.body?.n_estimators || 70)));
      const maxDepth = Math.min(16, Math.max(4, Number(req.body?.max_depth || 11)));
      const rows = db.getDiseaseRecords() as unknown as DiseaseSample[];
      modelBundle = trainRandomForestBundle(rows, { nEstimators, maxDepth, testRatio: 0.25, seed: 42 });
      res.json(modelBundle.metrics);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/resources/save', (req, res) => {
    try {
      const b = req.body;
      db.updateHospitalResources(String(b.location_name), {
        total_population: Number(b.total_population),
        available_beds: Number(b.available_beds),
        available_ventilators: Number(b.available_ventilators),
        available_medicines: Number(b.available_medicines),
        available_supplies: Number(b.available_supplies),
        hospitalization_rate: Number(b.hospitalization_rate),
        critical_care_rate: Number(b.critical_care_rate),
        medicine_per_patient: Number(b.medicine_per_patient),
        supplies_per_patient: Number(b.supplies_per_patient),
      });
      const calc = calcResources(b);
      db.saveResourceRequirement(calc);
      const risk = calc.predicted_cases >= 240 ? 'HIGH RISK' : calc.predicted_cases >= 110 ? 'MEDIUM RISK' : 'LOW RISK';
      db.replaceActiveAlerts(
        String(b.location_name),
        String(b.disease || 'Dengue'),
        buildAlerts(String(b.location_name), String(b.disease || 'Dengue'), risk, Number(b.predicted_cases), Number(b.predicted_cases) * 0.85, calc)
      );
      res.json({ result: calc });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/alerts', (req, res) => {
    try {
      res.json({
        rows: db.getAlerts({
          location: req.query.location ? String(req.query.location) : undefined,
          level: req.query.level ? String(req.query.level) : undefined,
          includeResolved: req.query.includeResolved === 'true',
        }),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/alerts/:id', (req, res) => {
    try {
      db.setAlertResolved(Number(req.params.id), Boolean(req.body.resolved));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/alerts/:id', (req, res) => {
    try {
      db.deleteAlert(Number(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/historical', (req, res) => {
    try {
      const rows = db.getDiseaseRecords({
        location: req.query.location ? String(req.query.location) : undefined,
        disease: req.query.disease ? String(req.query.disease) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      });
      res.json({ rows, locations: db.getLocations(), counts: db.getTableCounts() });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/upload-csv', (req, res) => {
    try {
      const csvText = String(req.body.csv || '');
      const parsed = parseCsv(csvText);
      if (parsed.length === 0) return res.status(400).json({ error: 'CSV has no data rows.' });
      const required = ['location', 'disease', 'temperature', 'humidity', 'rainfall', 'cases'];
      const missing = required.filter((k) => !(k in parsed[0]) && !(k === 'location' && 'location_name' in parsed[0]));
      if (missing.length > 0) return res.status(400).json({ error: `Missing required columns: ${missing.join(', ')}` });

      const knownLocs = new Set((db.getLocations() as Array<{ name: string }>).map((l) => l.name));
      const toInsert: Array<Record<string, unknown>> = [];
      for (const row of parsed) {
        const loc = row.location || row.location_name || 'Mysuru';
        if (!knownLocs.has(loc)) {
          db.upsertLocation({ name: loc, state: row.state || 'India', latitude: 12.9, longitude: 77.6, population: 1000000 });
          knownLocs.add(loc);
        }
        const month = Math.min(12, Math.max(1, Number(row.month || (row.date ? row.date.split('-')[1] : 1)) || 1));
        const year = Number(row.year || (row.date ? row.date.split('-')[0] : 2025)) || 2025;
        const cases = Math.max(0, Math.round(Number(row.cases) || 0));
        const dis = row.disease || 'Dengue';
        toInsert.push({
          location_name: loc,
          disease: dis,
          record_date: row.date || `${year}-${String(month).padStart(2, '0')}-01`,
          year,
          month,
          season: row.season || getSeasonFromMonth(month),
          temperature: Number(row.temperature) || 26,
          humidity: Number(row.humidity) || 65,
          rainfall: Number(row.rainfall) || 40,
          cases,
          prev_month_cases: Number(row.prev_month_cases) || cases,
          prev_3m_avg_cases: Number(row.prev_3m_avg_cases) || cases,
          risk_level: ['LOW RISK', 'MEDIUM RISK', 'HIGH RISK'].includes((row.risk_level || '').toUpperCase())
            ? row.risk_level.toUpperCase()
            : computeRiskFromCases(cases, dis),
          data_origin: 'user_upload',
        });
      }
      const count = db.insertDiseaseRecordsBulk(toInsert);
      const metrics = ensureModel(true).metrics;
      res.json({ inserted: count, metrics });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // SQLite Data Management CRUD routes
  app.get('/api/db/summary', (_req, res) => {
    try {
      res.json({
        counts: db.getTableCounts(),
        locations: db.getLocations(),
        predictions: db.getPredictions(undefined, 50),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/db/locations', (req, res) => {
    try {
      db.upsertLocation(req.body);
      res.json({ ok: true, locations: db.getLocations() });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/db/locations/:name', (req, res) => {
    try {
      db.deleteLocation(decodeURIComponent(req.params.name));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/db/disease', (req, res) => {
    try {
      const b = req.body;
      const month = Number(b.month);
      const year = Number(b.year);
      const cases = Number(b.cases);
      const id = db.insertDiseaseRecord({
        location_name: b.location_name,
        disease: b.disease,
        record_date: `${year}-${String(month).padStart(2, '0')}-01`,
        year,
        month,
        season: getSeasonFromMonth(month),
        temperature: Number(b.temperature),
        humidity: Number(b.humidity),
        rainfall: Number(b.rainfall),
        cases,
        prev_month_cases: cases,
        prev_3m_avg_cases: cases,
        risk_level: computeRiskFromCases(cases, b.disease),
        data_origin: 'manual_entry',
      });
      res.json({ id });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/db/disease/:id', (req, res) => {
    try {
      db.updateDiseaseRecord(Number(req.params.id), Number(req.body.cases), String(req.body.risk_level));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/db/disease/:id', (req, res) => {
    try {
      db.deleteDiseaseRecord(Number(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/db/predictions/:id', (req, res) => {
    try {
      db.deletePrediction(Number(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Browse & download the complete Python / Streamlit project folder
  app.get('/api/project-files', (_req, res) => {
    try {
      res.json({ root: 'AI_Healthcare_Intelligence', files: listProjectFiles(PY_PROJECT_DIR) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/project-file', (req, res) => {
    try {
      const rel = String(req.query.path || '');
      const resolved = path.resolve(PY_PROJECT_DIR, rel);
      if (!resolved.startsWith(PY_PROJECT_DIR + path.sep)) {
        return res.status(403).json({ error: 'Invalid file path' });
      }
      if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
        return res.status(404).json({ error: 'File not found' });
      }
      const content = fs.readFileSync(resolved, 'utf-8');
      res.json({ path: rel, content });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/download-project', (_req, res) => {
    try {
      const zip = new AdmZip();
      for (const file of listProjectFiles(PY_PROJECT_DIR)) {
        const full = path.join(PY_PROJECT_DIR, file.path);
        const dirName = path.dirname(`AI_Healthcare_Intelligence/${file.path}`);
        zip.addLocalFile(full, dirName === '.' ? '' : dirName);
      }
      const buffer = zip.toBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="AI_Healthcare_Intelligence.zip"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Healthcare Intelligence server running on http://localhost:${PORT}`);
  });
}

start();
