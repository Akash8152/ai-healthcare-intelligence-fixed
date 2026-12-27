export type PageKey =
  | 'dashboard'
  | 'weather'
  | 'prediction'
  | 'analytics'
  | 'resources'
  | 'alerts'
  | 'historical'
  | 'performance'
  | 'database'
  | 'about';

export interface WeatherForecastDay {
  date: string;
  temp_max: number;
  temp_min: number;
  humidity: number;
  rainfall: number;
  condition: string;
}

export interface WeatherInfo {
  city: string;
  latitude: number;
  longitude: number;
  temperature: number;
  humidity: number;
  rainfall: number;
  condition: string;
  forecast: WeatherForecastDay[];
  is_live: boolean;
  source_label: string;
  error: string | null;
  history?: Array<Record<string, unknown>>;
}

export interface DiseaseRow {
  id: number;
  location_name: string;
  disease: string;
  record_date: string;
  year: number;
  month: number;
  season: string;
  temperature: number;
  humidity: number;
  rainfall: number;
  cases: number;
  prev_month_cases: number;
  prev_3m_avg_cases: number;
  risk_level: string;
  data_origin: string;
}

export interface PredictionResult {
  disease: string;
  month: number;
  season: string;
  predicted_risk: 'LOW RISK' | 'MEDIUM RISK' | 'HIGH RISK';
  risk_confidence: number;
  class_probabilities: Record<string, number>;
  predicted_cases: number;
  uncertainty_range: [number, number];
  model_origin: string;
  trained_at: string;
}

export interface ResourceCalc {
  location_name: string;
  disease: string;
  predicted_cases: number;
  total_population: number;
  required_beds: number;
  available_beds: number;
  bed_gap: number;
  bed_status: string;
  required_ventilators: number;
  available_ventilators: number;
  ventilator_gap: number;
  ventilator_status: string;
  required_medicines: number;
  available_medicines: number;
  medicine_gap: number;
  medicine_status: string;
  required_supplies: number;
  available_supplies: number;
  supplies_gap: number;
  supplies_status: string;
  beds_per_1000: number;
  ventilators_per_1000: number;
}

export interface AlertItem {
  id: number;
  location_name: string;
  disease: string;
  alert_type: string;
  alert_level: 'GREEN' | 'YELLOW' | 'RED';
  title: string;
  message: string;
  metric_value: number | null;
  threshold_value: number | null;
  is_resolved: number;
  created_at: string;
}

export interface LocationItem {
  id: number;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  population: number;
}

export interface OverviewData {
  location: string;
  disease: string;
  weather: WeatherInfo;
  weatherHistory: Array<{ record_date: string; temperature: number; humidity: number; rainfall: number }>;
  diseaseHistory: DiseaseRow[];
  riskDistribution: Array<{ name: string; value: number }>;
  prediction: PredictionResult;
  resources: ResourceCalc;
  resourceConfig: Record<string, number>;
  alerts: AlertItem[];
  locations: LocationItem[];
}

export interface ModelMetrics {
  trained_at: string;
  data_origin: string;
  split_strategy: string;
  total_samples: number;
  train_samples: number;
  test_samples: number;
  train_date_range: string;
  test_date_range: string;
  diseases_supported: string[];
  hyperparameters: { n_estimators: number; max_depth: number; test_ratio: number };
  classifier: {
    algorithm: string;
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    confusion_matrix: number[][];
    labels: string[];
    feature_importance: Record<string, number>;
  };
  regressor: {
    algorithm: string;
    mae: number;
    mse: number;
    rmse: number;
    r2_score: number;
    feature_importance: Record<string, number>;
  };
  holdout_preview: Array<{
    location: string;
    disease: string;
    date: string;
    cases: number;
    predicted_cases: number;
    risk_level: string;
    predicted_risk: string;
  }>;
  disclaimer: string;
}

export interface SavedPrediction {
  id: number;
  location_name: string;
  disease: string;
  forecast_month: number;
  season: string;
  temperature: number;
  humidity: number;
  rainfall: number;
  historical_cases: number;
  previous_trend: number;
  predicted_risk: string;
  risk_confidence: number;
  predicted_cases: number;
  model_version: string;
  data_source: string;
  created_at: string;
}

export interface ProjectFileMeta {
  path: string;
  size: number;
  ext: string;
}
