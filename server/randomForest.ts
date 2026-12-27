/**
 * Genuine Random Forest Classifier & Regressor for the live Web Preview API.
 * Mirrors the Python Scikit-learn pipeline (same features, same time-aware split,
 * same synthetic/uploaded dataset) so predictions, confusion matrix, feature
 * importances, and error metrics are all computed dynamically — never hardcoded.
 */

export interface DiseaseSample {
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

export const RISK_LABELS = ['LOW RISK', 'MEDIUM RISK', 'HIGH RISK'] as const;
export const SEASON_MAP: Record<string, number> = {
  Winter: 0,
  Summer: 1,
  Monsoon: 2,
  'Post-Monsoon': 3,
};
export const BASE_DISEASE_MAP: Record<string, number> = {
  Dengue: 0,
  Malaria: 1,
  Influenza: 2,
};

export const FEATURE_NAMES = [
  'temperature',
  'rainfall',
  'humidity',
  'month',
  'season_code',
  'disease_code',
  'prev_month_cases',
  'prev_3m_avg_cases',
] as const;

export function getSeasonFromMonth(month: number): string {
  if (month === 12 || month === 1 || month === 2) return 'Winter';
  if (month >= 3 && month <= 5) return 'Summer';
  if (month >= 6 && month <= 9) return 'Monsoon';
  return 'Post-Monsoon';
}

export function computeRiskFromCases(cases: number, disease: string): string {
  if (disease === 'Dengue') {
    if (cases < 110) return 'LOW RISK';
    if (cases < 240) return 'MEDIUM RISK';
    return 'HIGH RISK';
  }
  if (disease === 'Malaria') {
    if (cases < 85) return 'LOW RISK';
    if (cases < 185) return 'MEDIUM RISK';
    return 'HIGH RISK';
  }
  if (cases < 140) return 'LOW RISK';
  if (cases < 290) return 'MEDIUM RISK';
  return 'HIGH RISK';
}

// Deterministic mulberry32 PRNG matching seed behavior across retrains
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface TreeNode {
  leaf: boolean;
  value?: number;
  probs?: number[];
  feature?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function giniImpurity(counts: number[], total: number): number {
  if (total === 0) return 0;
  let sumSq = 0;
  for (const c of counts) {
    const p = c / total;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function buildClassifierTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
  rng: () => number,
  importanceAccum: number[],
  numClasses = 3
): TreeNode {
  const counts = new Array(numClasses).fill(0);
  for (const idx of indices) counts[y[idx]] += 1;
  const total = indices.length;

  let nonZero = 0;
  let bestClass = 0;
  for (let c = 0; c < numClasses; c++) {
    if (counts[c] > 0) nonZero++;
    if (counts[c] > counts[bestClass]) bestClass = c;
  }

  if (depth >= maxDepth || total <= minLeaf * 2 || nonZero === 1) {
    return {
      leaf: true,
      value: bestClass,
      probs: counts.map((c) => c / Math.max(1, total)),
    };
  }

  const numFeatures = X[0].length;
  const mtry = Math.max(2, Math.floor(Math.sqrt(numFeatures)));
  const featPool = Array.from({ length: numFeatures }, (_, i) => i);
  for (let i = featPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [featPool[i], featPool[j]] = [featPool[j], featPool[i]];
  }
  const selectedFeats = featPool.slice(0, mtry);

  const parentGini = giniImpurity(counts, total);
  let bestGain = 1e-9;
  let bestFeat = -1;
  let bestThresh = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const f of selectedFeats) {
    const vals = indices.map((idx) => X[idx][f]).sort((a, b) => a - b);
    const step = Math.max(1, Math.floor(vals.length / 10));
    let prev = NaN;
    for (let k = step; k < vals.length; k += step) {
      const thresh = (vals[k - 1] + vals[k]) / 2;
      if (thresh === prev) continue;
      prev = thresh;

      const leftCounts = new Array(numClasses).fill(0);
      const rightCounts = new Array(numClasses).fill(0);
      let lc = 0;
      let rc = 0;

      for (const idx of indices) {
        if (X[idx][f] <= thresh) {
          leftCounts[y[idx]]++;
          lc++;
        } else {
          rightCounts[y[idx]]++;
          rc++;
        }
      }
      if (lc < minLeaf || rc < minLeaf) continue;

      const childGini =
        (lc / total) * giniImpurity(leftCounts, lc) +
        (rc / total) * giniImpurity(rightCounts, rc);
      const gain = parentGini - childGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = f;
        bestThresh = thresh;
      }
    }
  }

  if (bestFeat === -1) {
    return {
      leaf: true,
      value: bestClass,
      probs: counts.map((c) => c / Math.max(1, total)),
    };
  }

  bestLeft = [];
  bestRight = [];
  for (const idx of indices) {
    if (X[idx][bestFeat] <= bestThresh) bestLeft.push(idx);
    else bestRight.push(idx);
  }

  importanceAccum[bestFeat] += bestGain * total;

  return {
    leaf: false,
    feature: bestFeat,
    threshold: bestThresh,
    left: buildClassifierTree(X, y, bestLeft, depth + 1, maxDepth, minLeaf, rng, importanceAccum, numClasses),
    right: buildClassifierTree(X, y, bestRight, depth + 1, maxDepth, minLeaf, rng, importanceAccum, numClasses),
  };
}

function buildRegressorTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
  rng: () => number,
  importanceAccum: number[]
): TreeNode {
  const total = indices.length;
  let sum = 0;
  let sumSq = 0;
  for (const idx of indices) {
    const v = y[idx];
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / Math.max(1, total);
  const parentVar = Math.max(0, sumSq / Math.max(1, total) - mean * mean);

  if (depth >= maxDepth || total <= minLeaf * 2 || parentVar < 1e-6) {
    return { leaf: true, value: mean };
  }

  const numFeatures = X[0].length;
  const mtry = Math.max(2, Math.floor(numFeatures * 0.65));
  const featPool = Array.from({ length: numFeatures }, (_, i) => i);
  for (let i = featPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [featPool[i], featPool[j]] = [featPool[j], featPool[i]];
  }
  const selectedFeats = featPool.slice(0, mtry);

  let bestGain = 1e-9;
  let bestFeat = -1;
  let bestThresh = 0;

  for (const f of selectedFeats) {
    const vals = indices.map((idx) => X[idx][f]).sort((a, b) => a - b);
    const step = Math.max(1, Math.floor(vals.length / 10));
    let prev = NaN;
    for (let k = step; k < vals.length; k += step) {
      const thresh = (vals[k - 1] + vals[k]) / 2;
      if (thresh === prev) continue;
      prev = thresh;

      let lSum = 0;
      let lSumSq = 0;
      let lc = 0;
      let rSum = 0;
      let rSumSq = 0;
      let rc = 0;

      for (const idx of indices) {
        const v = y[idx];
        if (X[idx][f] <= thresh) {
          lSum += v;
          lSumSq += v * v;
          lc++;
        } else {
          rSum += v;
          rSumSq += v * v;
          rc++;
        }
      }
      if (lc < minLeaf || rc < minLeaf) continue;

      const lVar = Math.max(0, lSumSq / lc - (lSum / lc) ** 2);
      const rVar = Math.max(0, rSumSq / rc - (rSum / rc) ** 2);
      const gain = parentVar - ((lc / total) * lVar + (rc / total) * rVar);
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = f;
        bestThresh = thresh;
      }
    }
  }

  if (bestFeat === -1) {
    return { leaf: true, value: mean };
  }

  const left: number[] = [];
  const right: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeat] <= bestThresh) left.push(idx);
    else right.push(idx);
  }

  importanceAccum[bestFeat] += bestGain * total;

  return {
    leaf: false,
    feature: bestFeat,
    threshold: bestThresh,
    left: buildRegressorTree(X, y, left, depth + 1, maxDepth, minLeaf, rng, importanceAccum),
    right: buildRegressorTree(X, y, right, depth + 1, maxDepth, minLeaf, rng, importanceAccum),
  };
}

function predictTree(node: TreeNode, x: number[]): TreeNode {
  let curr = node;
  while (!curr.leaf && curr.feature !== undefined && curr.threshold !== undefined) {
    curr = x[curr.feature] <= curr.threshold ? curr.left! : curr.right!;
  }
  return curr;
}

export interface TrainedMetrics {
  trained_at: string;
  data_origin: string;
  split_strategy: string;
  total_samples: number;
  train_samples: number;
  test_samples: number;
  train_date_range: string;
  test_date_range: string;
  diseases_supported: string[];
  disease_map: Record<string, number>;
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

export interface EnsembleBundle {
  clfTrees: TreeNode[];
  regTrees: TreeNode[];
  diseaseMap: Record<string, number>;
  metrics: TrainedMetrics;
}

function normalizeImportance(raw: number[]): Record<string, number> {
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const pairs = FEATURE_NAMES.map((name, i) => [name, Math.round((raw[i] / sum) * 10000) / 10000] as const);
  pairs.sort((a, b) => b[1] - a[1]);
  const out: Record<string, number> = {};
  for (const [k, v] of pairs) out[k] = v;
  return out;
}

export function trainRandomForestBundle(
  records: DiseaseSample[],
  options: { nEstimators?: number; maxDepth?: number; testRatio?: number; seed?: number } = {}
): EnsembleBundle {
  const nEstimators = options.nEstimators ?? 60;
  const maxDepth = options.maxDepth ?? 10;
  const testRatio = options.testRatio ?? 0.25;
  const rng = createRng(options.seed ?? 42);

  const diseaseMap: Record<string, number> = { ...BASE_DISEASE_MAP };
  for (const r of records) {
    if (!(r.disease in diseaseMap)) {
      diseaseMap[r.disease] = Object.keys(diseaseMap).length;
    }
  }

  // Chronological time-aware split (no future leakage)
  const ordered = [...records].sort((a, b) => a.record_date.localeCompare(b.record_date));
  const uniqueDates = Array.from(new Set(ordered.map((r) => r.record_date))).sort();
  const cutoffIdx = Math.max(1, Math.floor(uniqueDates.length * (1 - testRatio)));
  const cutoffDate = uniqueDates[Math.min(cutoffIdx, uniqueDates.length - 1)];

  const trainRows = ordered.filter((r) => r.record_date < cutoffDate);
  const testRows = ordered.filter((r) => r.record_date >= cutoffDate);

  const toVec = (r: DiseaseSample): number[] => [
    r.temperature,
    r.rainfall,
    r.humidity,
    r.month,
    SEASON_MAP[r.season] ?? SEASON_MAP[getSeasonFromMonth(r.month)] ?? 0,
    diseaseMap[r.disease] ?? 0,
    r.prev_month_cases,
    r.prev_3m_avg_cases,
  ];

  const XTrain = trainRows.map(toVec);
  const yTrainClf = trainRows.map((r) => Math.max(0, RISK_LABELS.indexOf(r.risk_level as (typeof RISK_LABELS)[number])));
  const yTrainReg = trainRows.map((r) => r.cases);

  const clfImp = new Array(FEATURE_NAMES.length).fill(0);
  const regImp = new Array(FEATURE_NAMES.length).fill(0);
  const clfTrees: TreeNode[] = [];
  const regTrees: TreeNode[] = [];

  for (let t = 0; t < nEstimators; t++) {
    const bootIndices = Array.from({ length: XTrain.length }, () => Math.floor(rng() * XTrain.length));
    clfTrees.push(buildClassifierTree(XTrain, yTrainClf, bootIndices, 0, maxDepth, 2, rng, clfImp, 3));
    regTrees.push(buildRegressorTree(XTrain, yTrainReg, bootIndices, 0, maxDepth, 2, rng, regImp));
  }

  // Evaluate on held-out future window
  const cm = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let correct = 0;
  let absErr = 0;
  let sqErr = 0;
  const actuals: number[] = [];
  const preds: number[] = [];
  const holdoutPreview: TrainedMetrics['holdout_preview'] = [];

  for (const r of testRows) {
    const x = toVec(r);
    const actualRiskIdx = Math.max(0, RISK_LABELS.indexOf(r.risk_level as (typeof RISK_LABELS)[number]));

    const avgProbs = [0, 0, 0];
    for (const tree of clfTrees) {
      const leaf = predictTree(tree, x);
      for (let c = 0; c < 3; c++) avgProbs[c] += (leaf.probs?.[c] ?? 0) / clfTrees.length;
    }
    let predRiskIdx = 0;
    for (let c = 1; c < 3; c++) if (avgProbs[c] > avgProbs[predRiskIdx]) predRiskIdx = c;

    cm[actualRiskIdx][predRiskIdx] += 1;
    if (actualRiskIdx === predRiskIdx) correct += 1;

    let regSum = 0;
    for (const tree of regTrees) regSum += predictTree(tree, x).value ?? 0;
    const predCases = Math.max(0, regSum / regTrees.length);

    actuals.push(r.cases);
    preds.push(predCases);
    absErr += Math.abs(r.cases - predCases);
    sqErr += (r.cases - predCases) ** 2;

    holdoutPreview.push({
      location: r.location_name,
      disease: r.disease,
      date: r.record_date,
      cases: r.cases,
      predicted_cases: Math.round(predCases * 10) / 10,
      risk_level: r.risk_level,
      predicted_risk: RISK_LABELS[predRiskIdx],
    });
  }

  const nTest = Math.max(1, testRows.length);
  const accuracy = correct / nTest;

  // Weighted precision, recall, F1
  let wPrec = 0;
  let wRec = 0;
  let wF1 = 0;
  for (let c = 0; c < 3; c++) {
    const tp = cm[c][c];
    const rowSum = cm[c][0] + cm[c][1] + cm[c][2];
    const colSum = cm[0][c] + cm[1][c] + cm[2][c];
    const prec = colSum > 0 ? tp / colSum : 0;
    const rec = rowSum > 0 ? tp / rowSum : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    const weight = rowSum / nTest;
    wPrec += prec * weight;
    wRec += rec * weight;
    wF1 += f1 * weight;
  }

  const mae = absErr / nTest;
  const mse = sqErr / nTest;
  const rmse = Math.sqrt(mse);
  const meanY = actuals.reduce((a, b) => a + b, 0) / nTest;
  const ssTot = actuals.reduce((a, b) => a + (b - meanY) ** 2, 0) || 1;
  const r2 = 1 - sqErr / ssTot;

  const origins = Array.from(new Set(records.map((r) => r.data_origin)));
  const dataOrigin = origins.length === 1 ? origins[0] : 'mixed';

  const metrics: TrainedMetrics = {
    trained_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    data_origin: dataOrigin,
    split_strategy: 'Time-Aware Chronological Split (No Future Data Leakage)',
    total_samples: ordered.length,
    train_samples: trainRows.length,
    test_samples: testRows.length,
    train_date_range: `${trainRows[0]?.record_date.slice(0, 7) ?? ''} to ${trainRows[trainRows.length - 1]?.record_date.slice(0, 7) ?? ''}`,
    test_date_range: `${testRows[0]?.record_date.slice(0, 7) ?? ''} to ${testRows[testRows.length - 1]?.record_date.slice(0, 7) ?? ''}`,
    diseases_supported: Object.keys(diseaseMap).sort(),
    disease_map: diseaseMap,
    hyperparameters: { n_estimators: nEstimators, max_depth: maxDepth, test_ratio: testRatio },
    classifier: {
      algorithm: 'RandomForestClassifier',
      accuracy: Math.round(accuracy * 10000) / 10000,
      precision: Math.round(wPrec * 10000) / 10000,
      recall: Math.round(wRec * 10000) / 10000,
      f1_score: Math.round(wF1 * 10000) / 10000,
      confusion_matrix: cm,
      labels: [...RISK_LABELS],
      feature_importance: normalizeImportance(clfImp),
    },
    regressor: {
      algorithm: 'RandomForestRegressor',
      mae: Math.round(mae * 100) / 100,
      mse: Math.round(mse * 100) / 100,
      rmse: Math.round(rmse * 100) / 100,
      r2_score: Math.round(r2 * 10000) / 10000,
      feature_importance: normalizeImportance(regImp),
    },
    holdout_preview: holdoutPreview.slice(-48),
    disclaimer:
      dataOrigin === 'synthetic_demo'
        ? 'Trained on synthetic demonstration data — NOT a clinically validated disease-prediction model.'
        : 'Trained on user-supplied or combined CSV data — validate independently before operational use.',
  };

  return { clfTrees, regTrees, diseaseMap, metrics };
}

export function runEnsemblePrediction(
  bundle: EnsembleBundle,
  input: {
    temperature: number;
    rainfall: number;
    humidity: number;
    month: number;
    disease: string;
    historical_cases: number;
    previous_trend: number;
  }
) {
  const season = getSeasonFromMonth(input.month);
  const x = [
    input.temperature,
    input.rainfall,
    input.humidity,
    input.month,
    SEASON_MAP[season] ?? 0,
    bundle.diseaseMap[input.disease] ?? 0,
    input.historical_cases,
    input.previous_trend,
  ];

  const probs = [0, 0, 0];
  for (const tree of bundle.clfTrees) {
    const leaf = predictTree(tree, x);
    for (let c = 0; c < 3; c++) probs[c] += (leaf.probs?.[c] ?? 0) / bundle.clfTrees.length;
  }
  let bestIdx = 0;
  for (let c = 1; c < 3; c++) if (probs[c] > probs[bestIdx]) bestIdx = c;

  const treeVals = bundle.regTrees.map((t) => predictTree(t, x).value ?? 0);
  const meanCases = treeVals.reduce((a, b) => a + b, 0) / Math.max(1, treeVals.length);
  const std = Math.sqrt(
    treeVals.reduce((a, b) => a + (b - meanCases) ** 2, 0) / Math.max(1, treeVals.length)
  );

  return {
    disease: input.disease,
    month: input.month,
    season,
    predicted_risk: RISK_LABELS[bestIdx],
    risk_confidence: Math.round(probs[bestIdx] * 1000) / 10,
    class_probabilities: {
      'LOW RISK': Math.round(probs[0] * 1000) / 10,
      'MEDIUM RISK': Math.round(probs[1] * 1000) / 10,
      'HIGH RISK': Math.round(probs[2] * 1000) / 10,
    },
    predicted_cases: Math.max(0, Math.round(meanCases * 10) / 10),
    uncertainty_range: [
      Math.max(0, Math.round((meanCases - std) * 10) / 10),
      Math.round((meanCases + std) * 10) / 10,
    ] as [number, number],
    model_origin: bundle.metrics.data_origin,
    trained_at: bundle.metrics.trained_at,
  };
}
