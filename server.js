const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const math = require('mathjs');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const DATASETS_FILE = path.join(DATA_DIR, 'datasets.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const BLANK_HISTORY_FILE = path.join(DATA_DIR, 'blank-history.json');

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATASETS_FILE)) {
    fs.writeFileSync(DATASETS_FILE, JSON.stringify([], null, 2));
  }
  if (!fs.existsSync(HISTORY_FILE)) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify([], null, 2));
  }
  if (!fs.existsSync(BLANK_HISTORY_FILE)) {
    fs.writeFileSync(BLANK_HISTORY_FILE, JSON.stringify([], null, 2));
  }
}
ensureDataFiles();

function readJsonFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    return [];
  }
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function linearRegression(points) {
  const n = points.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  points.forEach(p => {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  });
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return { a: slope, b: intercept };
}

function exponentialRegression(points) {
  const invalidPoints = points.filter(p => p.y <= 0);
  if (invalidPoints.length > 0) {
    const indices = invalidPoints.map((_, i) => {
      const idx = points.indexOf(invalidPoints[i]) + 1;
      return `#${idx}(y=${invalidPoints[i].y})`;
    }).join(', ');
    throw new Error(`指数拟合要求所有Y值必须大于0，存在非法点: ${indices}`);
  }
  const n = points.length;
  const logPoints = points.map(p => ({ x: p.x, y: Math.log(p.y) }));
  const linearResult = linearRegression(logPoints);
  return { a: Math.exp(linearResult.b), b: linearResult.a };
}

function quadraticRegression(points) {
  const n = points.length;
  const rows = points.map(p => [p.x * p.x, p.x, 1]);
  const A = math.matrix(rows);
  const b = math.matrix(points.map(p => p.y));
  const AT = math.transpose(A);
  const ATA = math.multiply(AT, A);
  const ATb = math.multiply(AT, b);
  try {
    const ATAInv = math.inv(ATA);
    const x = math.multiply(ATAInv, ATb);
    const result = x.toArray();
    return { a: result[0], b: result[1], c: result[2] };
  } catch (e) {
    return { a: 0, b: 0, c: 0 };
  }
}

function calculateMetrics(points, modelType, params) {
  const n = points.length;
  let yMean = 0;
  points.forEach(p => yMean += p.y);
  yMean /= n;

  let ssTotal = 0;
  let ssResidual = 0;
  const residuals = [];
  let maeSum = 0;
  let rmseSum = 0;

  points.forEach(p => {
    let predicted;
    switch (modelType) {
      case 'linear':
        predicted = params.a * p.x + params.b;
        break;
      case 'exponential':
        predicted = params.a * Math.exp(params.b * p.x);
        break;
      case 'quadratic':
        predicted = params.a * p.x * p.x + params.b * p.x + params.c;
        break;
    }
    const residual = p.y - predicted;
    residuals.push(residual);
    ssResidual += residual * residual;
    ssTotal += (p.y - yMean) * (p.y - yMean);
    maeSum += Math.abs(residual);
    rmseSum += residual * residual;
  });

  const rSquared = 1 - (ssResidual / ssTotal);
  const mse = ssResidual / n;
  const rmse = Math.sqrt(rmseSum / n);
  const mae = maeSum / n;

  const residualStd = math.std(residuals);

  const outliers = residuals.map((r, i) => {
    const zScore = Math.abs(r - math.mean(residuals)) / residualStd;
    return { index: i, isOutlier: zScore > 2, zScore: zScore, residual: r };
  });

  return { rSquared, mse, rmse, mae, residuals, outliers };
}

function generateCurvePoints(points, modelType, params, numPoints = 100) {
  const xs = points.map(p => p.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const range = maxX - minX || 1;
  const extendedMin = minX - range * 0.1;
  const extendedMax = maxX + range * 0.1;
  const step = (extendedMax - extendedMin) / (numPoints - 1);
  const curvePoints = [];
  for (let i = 0; i < numPoints; i++) {
    const x = extendedMin + i * step;
    let y;
    switch (modelType) {
      case 'linear':
        y = params.a * x + params.b;
        break;
      case 'exponential':
        y = params.a * Math.exp(params.b * x);
        break;
      case 'quadratic':
        y = params.a * x * x + params.b * x + params.c;
        break;
    }
    curvePoints.push({ x, y });
  }
  return curvePoints;
}

function matchBlankSubtract(blankPoints, samplePoints, strategy, tolerance = 0.001) {
  const matched = [];
  const unmatchedBlank = [];
  const unmatchedSample = [];

  const blankMap = new Map();
  blankPoints.forEach((p, i) => {
    const key = strategy === 'exact' ? p.x.toString() : p.x.toFixed(6);
    if (!blankMap.has(key)) {
      blankMap.set(key, []);
    }
    blankMap.get(key).push({ ...p, origIndex: i });
  });

  const usedBlankIndices = new Set();

  samplePoints.forEach((sample, sampleIdx) => {
    let bestMatch = null;
    let bestDiff = Infinity;

    if (strategy === 'exact') {
      const key = sample.x.toString();
      if (blankMap.has(key) && blankMap.get(key).length > 0) {
        const candidates = blankMap.get(key);
        for (const b of candidates) {
          if (!usedBlankIndices.has(b.origIndex)) {
            bestMatch = b;
            break;
          }
        }
      }
    } else if (strategy === 'nearest') {
      for (const blank of blankPoints) {
        const diff = Math.abs(blank.x - sample.x);
        if (diff <= tolerance && diff < bestDiff && !usedBlankIndices.has(blank.origIndex)) {
          bestDiff = diff;
          bestMatch = blank;
        }
      }
    } else if (strategy === 'interpolate') {
      const sortedBlank = [...blankPoints].sort((a, b) => a.x - b.x);
      if (sample.x < sortedBlank[0].x || sample.x > sortedBlank[sortedBlank.length - 1].x) {
        bestMatch = null;
      } else {
        let lower = sortedBlank[0];
        let upper = sortedBlank[sortedBlank.length - 1];
        for (let i = 0; i < sortedBlank.length - 1; i++) {
          if (sortedBlank[i].x <= sample.x && sortedBlank[i + 1].x >= sample.x) {
            lower = sortedBlank[i];
            upper = sortedBlank[i + 1];
            break;
          }
        }
        if (upper.x === lower.x) {
          bestMatch = { x: sample.x, y: lower.y, origIndex: -1, interpolated: true };
        } else {
          const ratio = (sample.x - lower.x) / (upper.x - lower.x);
          const interpolatedY = lower.y + ratio * (upper.y - lower.y);
          bestMatch = { x: sample.x, y: interpolatedY, origIndex: -1, interpolated: true };
        }
      }
    }

    if (bestMatch) {
      matched.push({
        x: sample.x,
        y: sample.y - bestMatch.y,
        sampleY: sample.y,
        blankY: bestMatch.y,
        blankX: bestMatch.x,
        sampleIndex: sampleIdx,
        blankIndex: bestMatch.origIndex,
        interpolated: bestMatch.interpolated || false,
        matchDiff: Math.abs(bestMatch.x - sample.x)
      });
      if (bestMatch.origIndex >= 0) {
        usedBlankIndices.add(bestMatch.origIndex);
      }
    } else {
      unmatchedSample.push({ ...sample, origIndex: sampleIdx });
    }
  });

  blankPoints.forEach((b, i) => {
    if (!usedBlankIndices.has(i)) {
      unmatchedBlank.push({ ...b, origIndex: i });
    }
  });

  matched.sort((a, b) => a.x - b.x);

  return {
    matched,
    correctedPoints: matched.map(m => ({ x: m.x, y: m.y })),
    unmatchedBlank,
    unmatchedSample,
    stats: {
      blankCount: blankPoints.length,
      sampleCount: samplePoints.length,
      matchedCount: matched.length,
      unmatchedBlankCount: unmatchedBlank.length,
      unmatchedSampleCount: unmatchedSample.length
    }
  };
}

app.post('/api/blank-subtract', (req, res) => {
  const {
    blankBatchName,
    sampleBatchName,
    blankPoints,
    samplePoints,
    matchStrategy,
    tolerance
  } = req.body;

  if (!blankPoints || !Array.isArray(blankPoints) || blankPoints.length < 1) {
    return res.status(400).json({ error: '空白组至少需要1个数据点' });
  }
  if (!samplePoints || !Array.isArray(samplePoints) || samplePoints.length < 1) {
    return res.status(400).json({ error: '样品组至少需要1个数据点' });
  }
  if (!matchStrategy) {
    return res.status(400).json({ error: '请选择匹配策略' });
  }
  if (!['exact', 'nearest', 'interpolate'].includes(matchStrategy)) {
    return res.status(400).json({ error: '不支持的匹配策略' });
  }

  let result;
  try {
    result = matchBlankSubtract(blankPoints, samplePoints, matchStrategy, tolerance);
  } catch (e) {
    return res.status(400).json({ error: '空白扣除计算失败: ' + e.message });
  }

  const record = {
    id: generateId(),
    blankBatchName: blankBatchName || '空白组',
    sampleBatchName: sampleBatchName || '样品组',
    matchStrategy,
    tolerance: tolerance || 0.001,
    blankPoints,
    samplePoints,
    correctedPoints: result.correctedPoints,
    matchedDetails: result.matched,
    unmatchedBlank: result.unmatchedBlank,
    unmatchedSample: result.unmatchedSample,
    stats: result.stats,
    createdAt: new Date().toISOString()
  };

  const history = readJsonFile(BLANK_HISTORY_FILE);
  history.unshift(record);
  if (history.length > 50) {
    history.length = 50;
  }
  writeJsonFile(BLANK_HISTORY_FILE, history);

  res.json(record);
});

app.get('/api/blank-history', (req, res) => {
  const history = readJsonFile(BLANK_HISTORY_FILE);
  const summaries = history.map(h => ({
    id: h.id,
    blankBatchName: h.blankBatchName,
    sampleBatchName: h.sampleBatchName,
    matchStrategy: h.matchStrategy,
    stats: h.stats,
    createdAt: h.createdAt
  }));
  res.json(summaries);
});

app.get('/api/blank-history/:id', (req, res) => {
  const { id } = req.params;
  const history = readJsonFile(BLANK_HISTORY_FILE);
  const result = history.find(h => h.id === id);
  if (!result) {
    return res.status(404).json({ error: '记录不存在' });
  }
  res.json(result);
});

app.delete('/api/blank-history/:id', (req, res) => {
  const { id } = req.params;
  let history = readJsonFile(BLANK_HISTORY_FILE);
  const initialLength = history.length;
  history = history.filter(h => h.id !== id);
  if (history.length === initialLength) {
    return res.status(404).json({ error: '记录不存在' });
  }
  writeJsonFile(BLANK_HISTORY_FILE, history);
  res.json({ success: true });
});

app.get('/api/datasets', (req, res) => {
  const datasets = readJsonFile(DATASETS_FILE);
  res.json(datasets);
});

app.post('/api/datasets', (req, res) => {
  const { name, points } = req.body;
  if (!name || !points || !Array.isArray(points)) {
    return res.status(400).json({ error: '缺少必要参数' });
  }
  const datasets = readJsonFile(DATASETS_FILE);
  const dataset = {
    id: generateId(),
    name,
    points,
    createdAt: new Date().toISOString()
  };
  datasets.push(dataset);
  writeJsonFile(DATASETS_FILE, datasets);
  res.json(dataset);
});

app.put('/api/datasets/:id', (req, res) => {
  const { id } = req.params;
  const { name, points } = req.body;
  const datasets = readJsonFile(DATASETS_FILE);
  const index = datasets.findIndex(d => d.id === id);
  if (index === -1) {
    return res.status(404).json({ error: '数据集不存在' });
  }
  datasets[index].name = name || datasets[index].name;
  datasets[index].points = points || datasets[index].points;
  datasets[index].updatedAt = new Date().toISOString();
  writeJsonFile(DATASETS_FILE, datasets);
  res.json(datasets[index]);
});

app.delete('/api/datasets/:id', (req, res) => {
  const { id } = req.params;
  let datasets = readJsonFile(DATASETS_FILE);
  const initialLength = datasets.length;
  datasets = datasets.filter(d => d.id !== id);
  if (datasets.length === initialLength) {
    return res.status(404).json({ error: '数据集不存在' });
  }
  writeJsonFile(DATASETS_FILE, datasets);
  res.json({ success: true });
});

app.post('/api/fit', (req, res) => {
  const { datasetId, points, modelType, datasetName } = req.body;
  if (!points || !Array.isArray(points) || points.length < 2) {
    return res.status(400).json({ error: '至少需要2个数据点' });
  }
  if (!modelType) {
    return res.status(400).json({ error: '请选择拟合模型' });
  }

  let params;
  let modelEquation;

  try {
    switch (modelType) {
      case 'linear':
        params = linearRegression(points);
        modelEquation = `y = ${params.a.toFixed(6)}x + ${params.b.toFixed(6)}`;
        break;
      case 'exponential':
        params = exponentialRegression(points);
        modelEquation = `y = ${params.a.toFixed(6)} · e^(${params.b.toFixed(6)}x)`;
        break;
      case 'quadratic':
        params = quadraticRegression(points);
        modelEquation = `y = ${params.a.toFixed(6)}x² + ${params.b.toFixed(6)}x + ${params.c.toFixed(6)}`;
        break;
      default:
        return res.status(400).json({ error: '不支持的模型类型' });
    }
  } catch (e) {
    return res.status(400).json({ error: '拟合计算失败: ' + e.message });
  }

  const metrics = calculateMetrics(points, modelType, params);
  const curvePoints = generateCurvePoints(points, modelType, params);

  const result = {
    id: generateId(),
    datasetId: datasetId || null,
    datasetName: datasetName || '未命名数据集',
    modelType,
    params,
    modelEquation,
    metrics: {
      rSquared: metrics.rSquared,
      mse: metrics.mse,
      rmse: metrics.rmse,
      mae: metrics.mae
    },
    residuals: metrics.residuals,
    outliers: metrics.outliers,
    curvePoints,
    points,
    createdAt: new Date().toISOString()
  };

  const history = readJsonFile(HISTORY_FILE);
  history.unshift(result);
  if (history.length > 50) {
    history.length = 50;
  }
  writeJsonFile(HISTORY_FILE, history);

  res.json(result);
});

app.get('/api/history', (req, res) => {
  const history = readJsonFile(HISTORY_FILE);
  const summaries = history.map(h => ({
    id: h.id,
    datasetId: h.datasetId,
    datasetName: h.datasetName,
    modelType: h.modelType,
    modelEquation: h.modelEquation,
    metrics: h.metrics,
    pointsCount: h.points.length,
    createdAt: h.createdAt
  }));
  res.json(summaries);
});

app.get('/api/history/:id', (req, res) => {
  const { id } = req.params;
  const history = readJsonFile(HISTORY_FILE);
  const result = history.find(h => h.id === id);
  if (!result) {
    return res.status(404).json({ error: '记录不存在' });
  }
  res.json(result);
});

app.delete('/api/history/:id', (req, res) => {
  const { id } = req.params;
  let history = readJsonFile(HISTORY_FILE);
  const initialLength = history.length;
  history = history.filter(h => h.id !== id);
  if (history.length === initialLength) {
    return res.status(404).json({ error: '记录不存在' });
  }
  writeJsonFile(HISTORY_FILE, history);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`实验曲线拟合台 服务器已启动: http://localhost:${PORT}`);
});
