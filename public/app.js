let fitChart = null;
let residualChart = null;
let blankCompareChart = null;
let correctedChart = null;
let currentResultId = null;
let currentDatasetId = null;
let isDirty = false;
let currentBlankResult = null;
let currentLeftTab = 'fitting';

const modelTypeLabels = {
  linear: '线性模型',
  exponential: '指数模型',
  quadratic: '二次曲线'
};

const matchStrategyLabels = {
  exact: '精确匹配',
  nearest: '最近邻匹配',
  interpolate: '线性插值'
};

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.className = `toast ${type} show`;
  toast.textContent = message;
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

function updateDatasetButtons() {
  const updateBtn = document.getElementById('updateDatasetBtn');
  if (currentDatasetId) {
    updateBtn.style.display = 'block';
    if (isDirty) {
      updateBtn.textContent = '💾 更新当前数据集 *';
    } else {
      updateBtn.textContent = '💾 更新当前数据集';
    }
  } else {
    updateBtn.style.display = 'none';
  }
}

function markDirty() {
  isDirty = true;
  updateDatasetButtons();
}

function clearDirty() {
  isDirty = false;
  updateDatasetButtons();
}

function initCharts() {
  const fitCtx = document.getElementById('fitChart').getContext('2d');
  const residualCtx = document.getElementById('residualChart').getContext('2d');

  fitChart = new Chart(fitCtx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '原始数据',
          data: [],
          backgroundColor: '#3b82f6',
          borderColor: '#3b82f6',
          pointRadius: 7,
          pointHoverRadius: 9,
          showLine: false
        },
        {
          label: '拟合曲线',
          data: [],
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderWidth: 3,
          pointRadius: 0,
          showLine: true,
          tension: 0.1,
          fill: false
        },
        {
          label: '异常点',
          data: [],
          backgroundColor: '#f59e0b',
          borderColor: '#d97706',
          pointRadius: 9,
          pointStyle: 'triangle',
          showLine: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(30, 41, 59, 0.95)',
          titleFont: { size: 13 },
          bodyFont: { size: 12 },
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (context) => {
              const x = context.parsed.x?.toFixed(4) || 0;
              const y = context.parsed.y?.toFixed(4) || 0;
              return `(${x}, ${y})`;
            }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'X 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'Y 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        }
      }
    }
  });

  residualChart = new Chart(residualCtx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '残差',
          data: [],
          backgroundColor: '#8b5cf6',
          borderColor: '#8b5cf6',
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false
        },
        {
          label: '零参考线',
          data: [],
          borderColor: '#10b981',
          borderWidth: 2,
          borderDash: [8, 4],
          pointRadius: 0,
          showLine: true,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(30, 41, 59, 0.95)',
          titleFont: { size: 13 },
          bodyFont: { size: 12 },
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (context) => {
              if (context.datasetIndex === 0) {
                const x = context.parsed.x?.toFixed(4) || 0;
                const y = context.parsed.y?.toFixed(6) || 0;
                return `x=${x}, 残差=${y}`;
              }
              return '';
            }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'X 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: '残差 (观测值 - 预测值)', font: { size: 13, weight: '600' }, color: '#475569' }
        }
      }
    }
  });
}

function initBlankCharts() {
  const compareCtx = document.getElementById('blankCompareChart').getContext('2d');
  const correctedCtx = document.getElementById('correctedChart').getContext('2d');

  blankCompareChart = new Chart(compareCtx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '空白组',
          data: [],
          backgroundColor: '#64748b',
          borderColor: '#64748b',
          pointRadius: 5,
          pointHoverRadius: 7,
          showLine: true,
          borderWidth: 2,
          tension: 0.2,
          fill: false
        },
        {
          label: '样品组（校正前）',
          data: [],
          backgroundColor: '#3b82f6',
          borderColor: '#3b82f6',
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: true,
          borderWidth: 2,
          tension: 0.2,
          fill: false
        },
        {
          label: '校正后曲线',
          data: [],
          backgroundColor: '#10b981',
          borderColor: '#10b981',
          pointRadius: 0,
          borderWidth: 3,
          showLine: true,
          tension: 0.2,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(30, 41, 59, 0.95)',
          titleFont: { size: 13 },
          bodyFont: { size: 12 },
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (context) => {
              const x = context.parsed.x?.toFixed(4) || 0;
              const y = context.parsed.y?.toFixed(4) || 0;
              return `${context.dataset.label}: (${x}, ${y})`;
            }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'X 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'Y 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        }
      }
    }
  });

  correctedChart = new Chart(correctedCtx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '校正后数据',
          data: [],
          backgroundColor: '#10b981',
          borderColor: '#059669',
          pointRadius: 7,
          pointHoverRadius: 9,
          showLine: true,
          borderWidth: 2,
          tension: 0.2,
          fill: false
        },
        {
          label: '零参考线',
          data: [],
          borderColor: '#ef4444',
          borderWidth: 2,
          borderDash: [8, 4],
          pointRadius: 0,
          showLine: true,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(30, 41, 59, 0.95)',
          titleFont: { size: 13 },
          bodyFont: { size: 12 },
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (context) => {
              if (context.datasetIndex === 0) {
                const x = context.parsed.x?.toFixed(4) || 0;
                const y = context.parsed.y?.toFixed(4) || 0;
                return `校正后: (${x}, ${y})`;
              }
              return '';
            }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: 'X 轴', font: { size: 13, weight: '600' }, color: '#475569' }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.2)' },
          ticks: { font: { size: 12 }, color: '#64748b' },
          title: { display: true, text: '校正后 Y 值', font: { size: 13, weight: '600' }, color: '#475569' }
        }
      }
    }
  });
}

function addDataRow(x = '', y = '') {
  const tbody = document.getElementById('dataTableBody');
  const rowIndex = tbody.children.length + 1;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>${rowIndex}</td>
    <td><input type="number" step="any" class="x-input" value="${x}" placeholder="X"></td>
    <td><input type="number" step="any" class="y-input" value="${y}" placeholder="Y"></td>
    <td><button class="delete-row-btn" title="删除">✕</button></td>
  `;
  tr.querySelector('.delete-row-btn').addEventListener('click', () => {
    tr.remove();
    updateRowNumbers();
    markDirty();
  });
  tr.querySelectorAll('input').forEach(input => {
    input.addEventListener('input', markDirty);
  });
  tbody.appendChild(tr);
}

function updateRowNumbers() {
  const tbody = document.getElementById('dataTableBody');
  Array.from(tbody.children).forEach((tr, idx) => {
    tr.querySelector('td:first-child').textContent = idx + 1;
  });
}

function clearDataTable() {
  const tbody = document.getElementById('dataTableBody');
  tbody.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    addDataRow();
  }
  currentDatasetId = null;
  currentResultId = null;
  clearDirty();
  resetDisplay();
}

function resetDisplay() {
  document.getElementById('metricR2').textContent = '—';
  document.getElementById('metricMSE').textContent = '—';
  document.getElementById('metricRMSE').textContent = '—';
  document.getElementById('metricMAE').textContent = '—';
  document.getElementById('eqFormula').textContent = '等待拟合...';
  document.getElementById('outliersSection').style.display = 'none';

  if (fitChart) {
    fitChart.data.datasets.forEach(ds => ds.data = []);
    fitChart.update();
  }
  if (residualChart) {
    residualChart.data.datasets.forEach(ds => ds.data = []);
    residualChart.update();
  }
}

function getTableData() {
  const tbody = document.getElementById('dataTableBody');
  const points = [];
  Array.from(tbody.children).forEach(tr => {
    const xInput = tr.querySelector('.x-input');
    const yInput = tr.querySelector('.y-input');
    const x = parseFloat(xInput.value);
    const y = parseFloat(yInput.value);
    if (!isNaN(x) && !isNaN(y)) {
      points.push({ x, y });
    }
  });
  return points;
}

function setTableData(points) {
  const tbody = document.getElementById('dataTableBody');
  tbody.innerHTML = '';
  points.forEach(p => {
    addDataRow(p.x, p.y);
  });
}

function loadSampleData() {
  const samples = [
    { x: 1, y: 2.1 },
    { x: 2, y: 3.8 },
    { x: 3, y: 6.2 },
    { x: 4, y: 7.9 },
    { x: 5, y: 10.3 },
    { x: 6, y: 11.8 },
    { x: 7, y: 14.5 },
    { x: 8, y: 25.0 },
    { x: 9, y: 18.2 },
    { x: 10, y: 20.1 }
  ];
  setTableData(samples);
  document.getElementById('datasetName').value = '示例实验数据';
  currentDatasetId = null;
  currentResultId = null;
  resetDisplay();
  clearDirty();
  showToast('已加载示例数据', 'success');
}

async function performFit() {
  const points = getTableData();
  if (points.length < 2) {
    showToast('请至少输入2个有效数据点', 'error');
    return;
  }

  const modelType = document.querySelector('input[name="modelType"]:checked').value;
  const datasetName = document.getElementById('datasetName').value || '未命名数据集';

  const fitBtn = document.getElementById('fitBtn');
  const originalText = fitBtn.textContent;
  fitBtn.textContent = '⏳ 计算中...';
  fitBtn.disabled = true;

  try {
    const res = await fetch('/api/fit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ points, modelType, datasetName, datasetId: currentDatasetId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '拟合失败');

    displayFitResult(data);
    currentResultId = data.id;
    showToast('拟合完成！', 'success');
    loadHistory();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    fitBtn.textContent = originalText;
    fitBtn.disabled = false;
  }
}

function displayFitResult(result) {
  document.getElementById('metricR2').textContent = result.metrics.rSquared.toFixed(6);
  document.getElementById('metricMSE').textContent = result.metrics.mse.toFixed(6);
  document.getElementById('metricRMSE').textContent = result.metrics.rmse.toFixed(6);
  document.getElementById('metricMAE').textContent = result.metrics.mae.toFixed(6);
  document.getElementById('eqFormula').textContent = result.modelEquation;

  const normalPoints = [];
  const outlierPoints = [];
  const outlierIndices = new Set(result.outliers.filter(o => o.isOutlier).map(o => o.index));

  result.points.forEach((p, i) => {
    if (outlierIndices.has(i)) {
      outlierPoints.push(p);
    } else {
      normalPoints.push(p);
    }
  });

  fitChart.data.datasets[0].data = normalPoints;
  fitChart.data.datasets[1].data = result.curvePoints;
  fitChart.data.datasets[2].data = outlierPoints;
  fitChart.update();

  const residualData = result.points.map((p, i) => ({
    x: p.x,
    y: result.residuals[i]
  }));

  const xs = result.points.map(p => p.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const range = maxX - minX || 1;
  const zeroLine = [
    { x: minX - range * 0.1, y: 0 },
    { x: maxX + range * 0.1, y: 0 }
  ];

  residualChart.data.datasets[0].data = residualData;
  residualChart.data.datasets[1].data = zeroLine;
  residualChart.update();

  const outliersSection = document.getElementById('outliersSection');
  const outliersList = document.getElementById('outliersList');
  const actualOutliers = result.outliers.filter(o => o.isOutlier);

  if (actualOutliers.length > 0) {
    outliersSection.style.display = 'block';
    outliersList.innerHTML = actualOutliers.map(o => `
      <span class="outlier-badge">
        #${o.index + 1} (x=${result.points[o.index].x.toFixed(3)}, y=${result.points[o.index].y.toFixed(3)})
        Z=${o.zScore.toFixed(2)}
      </span>
    `).join('');
  } else {
    outliersSection.style.display = 'none';
  }
}

async function loadHistory() {
  try {
    const res = await fetch('/api/history');
    const history = await res.json();
    const historyList = document.getElementById('historyList');

    if (history.length === 0) {
      historyList.innerHTML = '<div class="empty-state">暂无历史记录</div>';
      return;
    }

    historyList.innerHTML = history.map(h => `
      <div class="history-item" data-id="${h.id}">
        <div class="history-title">${h.datasetName}</div>
        <span class="history-model">${modelTypeLabels[h.modelType] || h.modelType}</span>
        <div class="history-meta">
          <span>${h.pointsCount} 个点 · R²=${h.metrics.rSquared.toFixed(4)}</span>
          <span>${new Date(h.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div class="history-actions">
          <button class="btn-load" onclick="loadHistoryItem('${h.id}')">查看</button>
          <button class="btn-delete" onclick="deleteHistoryItem('${h.id}')">删除</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('加载历史失败:', err);
  }
}

async function loadHistoryItem(id) {
  try {
    const res = await fetch(`/api/history/${id}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    document.getElementById('datasetName').value = data.datasetName;
    document.querySelector(`input[name="modelType"][value="${data.modelType}"]`).checked = true;
    setTableData(data.points);
    displayFitResult(data);
    currentResultId = id;
    currentDatasetId = data.datasetId || null;
    clearDirty();
    showToast('已加载历史记录', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteHistoryItem(id) {
  if (!confirm('确定删除这条历史记录吗？')) return;
  try {
    const res = await fetch(`/api/history/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
    if (currentResultId === id) {
      currentResultId = null;
    }
    showToast('已删除', 'success');
    loadHistory();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadDatasets() {
  try {
    const res = await fetch('/api/datasets');
    const datasets = await res.json();
    const datasetsList = document.getElementById('datasetsList');

    if (datasets.length === 0) {
      datasetsList.innerHTML = '<div class="empty-state">暂无保存的数据集</div>';
      return;
    }

    datasetsList.innerHTML = datasets.map(d => `
      <div class="dataset-item" data-id="${d.id}">
        <div class="history-title">${d.name}</div>
        <div class="history-meta">
          <span>${d.points.length} 个点</span>
          <span>${new Date(d.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div class="history-actions">
          <button class="btn-load" onclick="loadDataset('${d.id}')">加载</button>
          <button class="btn-delete" onclick="deleteDataset('${d.id}')">删除</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('加载数据集失败:', err);
  }
}

async function saveCurrentDataset() {
  const points = getTableData();
  const name = document.getElementById('datasetName').value || '未命名数据集';

  if (points.length < 2) {
    showToast('请至少输入2个有效数据点', 'error');
    return;
  }

  try {
    const res = await fetch('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, points })
    });
    if (!res.ok) throw new Error('保存失败');
    const dataset = await res.json();
    currentDatasetId = dataset.id;
    clearDirty();
    showToast('已另存为新数据集', 'success');
    loadDatasets();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function updateCurrentDataset() {
  if (!currentDatasetId) {
    showToast('没有可更新的数据集，请先加载或另存为', 'error');
    return;
  }

  const points = getTableData();
  const name = document.getElementById('datasetName').value || '未命名数据集';

  if (points.length < 2) {
    showToast('请至少输入2个有效数据点', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/datasets/${currentDatasetId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, points })
    });
    if (!res.ok) throw new Error('更新失败');
    clearDirty();
    showToast('数据集已更新', 'success');
    loadDatasets();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadDataset(id) {
  try {
    const res = await fetch('/api/datasets');
    const datasets = await res.json();
    const dataset = datasets.find(d => d.id === id);
    if (!dataset) throw new Error('数据集不存在');

    document.getElementById('datasetName').value = dataset.name;
    setTableData(dataset.points);
    currentDatasetId = id;
    currentResultId = null;
    resetDisplay();
    clearDirty();
    showToast('已加载数据集', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteDataset(id) {
  if (!confirm('确定删除这个数据集吗？')) return;
  try {
    const res = await fetch(`/api/datasets/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
    if (currentDatasetId === id) {
      currentDatasetId = null;
      updateDatasetButtons();
    }
    showToast('已删除', 'success');
    loadDatasets();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function addBlankRow(x = '', y = '') {
  const tbody = document.getElementById('blankTableBody');
  const rowIndex = tbody.children.length + 1;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>${rowIndex}</td>
    <td><input type="number" step="any" class="blank-x-input" value="${x}" placeholder="X"></td>
    <td><input type="number" step="any" class="blank-y-input" value="${y}" placeholder="Y"></td>
    <td><button class="delete-row-btn" title="删除">✕</button></td>
  `;
  tr.querySelector('.delete-row-btn').addEventListener('click', () => {
    tr.remove();
    updateBlankRowNumbers();
  });
  tbody.appendChild(tr);
}

function updateBlankRowNumbers() {
  const tbody = document.getElementById('blankTableBody');
  Array.from(tbody.children).forEach((tr, idx) => {
    tr.querySelector('td:first-child').textContent = idx + 1;
  });
}

function addSampleRow(x = '', y = '') {
  const tbody = document.getElementById('sampleTableBody');
  const rowIndex = tbody.children.length + 1;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>${rowIndex}</td>
    <td><input type="number" step="any" class="sample-x-input" value="${x}" placeholder="X"></td>
    <td><input type="number" step="any" class="sample-y-input" value="${y}" placeholder="Y"></td>
    <td><button class="delete-row-btn" title="删除">✕</button></td>
  `;
  tr.querySelector('.delete-row-btn').addEventListener('click', () => {
    tr.remove();
    updateSampleRowNumbers();
  });
  tbody.appendChild(tr);
}

function updateSampleRowNumbers() {
  const tbody = document.getElementById('sampleTableBody');
  Array.from(tbody.children).forEach((tr, idx) => {
    tr.querySelector('td:first-child').textContent = idx + 1;
  });
}

function getBlankTableData() {
  const tbody = document.getElementById('blankTableBody');
  const points = [];
  Array.from(tbody.children).forEach(tr => {
    const xInput = tr.querySelector('.blank-x-input');
    const yInput = tr.querySelector('.blank-y-input');
    const x = parseFloat(xInput.value);
    const y = parseFloat(yInput.value);
    if (!isNaN(x) && !isNaN(y)) {
      points.push({ x, y });
    }
  });
  return points;
}

function getSampleTableData() {
  const tbody = document.getElementById('sampleTableBody');
  const points = [];
  Array.from(tbody.children).forEach(tr => {
    const xInput = tr.querySelector('.sample-x-input');
    const yInput = tr.querySelector('.sample-y-input');
    const x = parseFloat(xInput.value);
    const y = parseFloat(yInput.value);
    if (!isNaN(x) && !isNaN(y)) {
      points.push({ x, y });
    }
  });
  return points;
}

function setBlankTableData(points) {
  const tbody = document.getElementById('blankTableBody');
  tbody.innerHTML = '';
  points.forEach(p => {
    addBlankRow(p.x, p.y);
  });
}

function setSampleTableData(points) {
  const tbody = document.getElementById('sampleTableBody');
  tbody.innerHTML = '';
  points.forEach(p => {
    addSampleRow(p.x, p.y);
  });
}

function loadBlankSampleData() {
  const blankSamples = [
    { x: 1, y: 0.5 },
    { x: 2, y: 0.6 },
    { x: 3, y: 0.55 },
    { x: 4, y: 0.65 },
    { x: 5, y: 0.6 },
    { x: 6, y: 0.7 },
    { x: 7, y: 0.65 },
    { x: 8, y: 0.75 },
    { x: 9, y: 0.7 },
    { x: 10, y: 0.8 }
  ];
  setBlankTableData(blankSamples);
  document.getElementById('blankBatchName').value = '空白对照组-示例';
  showToast('已加载空白组示例数据', 'success');
}

function loadSampleSampleData() {
  const sampleSamples = [
    { x: 1, y: 2.6 },
    { x: 2, y: 4.4 },
    { x: 3, y: 6.75 },
    { x: 4, y: 8.55 },
    { x: 5, y: 10.9 },
    { x: 6, y: 12.5 },
    { x: 7, y: 15.15 },
    { x: 8, y: 17.25 },
    { x: 9, y: 18.9 },
    { x: 10, y: 20.9 }
  ];
  setSampleTableData(sampleSamples);
  document.getElementById('sampleBatchName').value = '待测样品组-示例';
  showToast('已加载样品组示例数据', 'success');
}

function clearBlankTable() {
  const tbody = document.getElementById('blankTableBody');
  tbody.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    addBlankRow();
  }
}

function clearSampleTable() {
  const tbody = document.getElementById('sampleTableBody');
  tbody.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    addSampleRow();
  }
}

function displayBlankResult(result) {
  currentBlankResult = result;

  document.getElementById('statBlankCount').textContent = result.stats.blankCount;
  document.getElementById('statSampleCount').textContent = result.stats.sampleCount;
  document.getElementById('statMatchedCount').textContent = result.stats.matchedCount;
  document.getElementById('statUnmatchedBlank').textContent = result.stats.unmatchedBlankCount;
  document.getElementById('statUnmatchedSample').textContent = result.stats.unmatchedSampleCount;

  blankCompareChart.data.datasets[0].data = result.blankPoints;
  blankCompareChart.data.datasets[1].data = result.samplePoints;
  blankCompareChart.data.datasets[2].data = result.correctedPoints;
  blankCompareChart.update();

  correctedChart.data.datasets[0].data = result.correctedPoints;

  const xs = result.correctedPoints.map(p => p.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const range = maxX - minX || 1;
  const zeroLine = [
    { x: minX - range * 0.1, y: 0 },
    { x: maxX + range * 0.1, y: 0 }
  ];
  correctedChart.data.datasets[1].data = zeroLine;
  correctedChart.update();

  const unmatchedSection = document.getElementById('unmatchedSection');
  const unmatchedBlankGroup = document.getElementById('unmatchedBlankGroup');
  const unmatchedSampleGroup = document.getElementById('unmatchedSampleGroup');
  const unmatchedBlankList = document.getElementById('unmatchedBlankList');
  const unmatchedSampleList = document.getElementById('unmatchedSampleList');

  if (result.stats.unmatchedBlankCount > 0 || result.stats.unmatchedSampleCount > 0) {
    unmatchedSection.style.display = 'block';

    if (result.stats.unmatchedBlankCount > 0) {
      unmatchedBlankGroup.style.display = 'block';
      unmatchedBlankList.innerHTML = result.unmatchedBlank.map(p => `
        <span class="unmatched-badge">
          #${p.origIndex + 1} (x=${p.x.toFixed(3)}, y=${p.y.toFixed(3)})
        </span>
      `).join('');
    } else {
      unmatchedBlankGroup.style.display = 'none';
    }

    if (result.stats.unmatchedSampleCount > 0) {
      unmatchedSampleGroup.style.display = 'block';
      unmatchedSampleList.innerHTML = result.unmatchedSample.map(p => `
        <span class="unmatched-badge">
          #${p.origIndex + 1} (x=${p.x.toFixed(3)}, y=${p.y.toFixed(3)})
        </span>
      `).join('');
    } else {
      unmatchedSampleGroup.style.display = 'none';
    }
  } else {
    unmatchedSection.style.display = 'none';
  }

  if (result.correctedPoints.length >= 2) {
    document.getElementById('fitCorrectedBtn').style.display = 'block';
  } else {
    document.getElementById('fitCorrectedBtn').style.display = 'none';
  }
}

async function performBlankSubtract() {
  const blankPoints = getBlankTableData();
  const samplePoints = getSampleTableData();

  if (blankPoints.length < 1) {
    showToast('空白组至少需要1个有效数据点', 'error');
    return;
  }
  if (samplePoints.length < 1) {
    showToast('样品组至少需要1个有效数据点', 'error');
    return;
  }

  const matchStrategy = document.querySelector('input[name="matchStrategy"]:checked').value;
  const blankBatchName = document.getElementById('blankBatchName').value || '空白组';
  const sampleBatchName = document.getElementById('sampleBatchName').value || '样品组';
  const tolerance = parseFloat(document.getElementById('toleranceValue').value) || 0.001;

  const btn = document.getElementById('blankSubtractBtn');
  const originalText = btn.textContent;
  btn.textContent = '⏳ 计算中...';
  btn.disabled = true;

  try {
    const res = await fetch('/api/blank-subtract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blankBatchName,
        sampleBatchName,
        blankPoints,
        samplePoints,
        matchStrategy,
        tolerance
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '空白扣除失败');

    displayBlankResult(data);
    switchCenterCharts('blank');
    document.getElementById('outliersSection').style.display = 'none';
    showToast(`空白扣除完成！成功匹配 ${data.stats.matchedCount} 个点`, 'success');
    loadBlankHistory();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

function fitWithCorrectedData() {
  if (!currentBlankResult || currentBlankResult.correctedPoints.length < 2) {
    showToast('校正后数据不足，无法拟合', 'error');
    return;
  }

  switchLeftTab('fitting');
  switchCenterCharts('fitting');
  document.getElementById('unmatchedSection').style.display = 'none';

  document.getElementById('datasetName').value = `${currentBlankResult.sampleBatchName}（空白校正后）`;
  setTableData(currentBlankResult.correctedPoints);
  currentDatasetId = null;
  currentResultId = null;
  resetDisplay();
  clearDirty();

  showToast('已将校正后数据载入拟合台，请点击执行拟合', 'info');
}

async function loadBlankHistory() {
  try {
    const res = await fetch('/api/blank-history');
    const history = await res.json();
    const historyList = document.getElementById('blankHistoryList');

    if (history.length === 0) {
      historyList.innerHTML = '<div class="empty-state">暂无空白扣除记录</div>';
      return;
    }

    historyList.innerHTML = history.map(h => `
      <div class="history-item" data-id="${h.id}">
        <div class="history-title">${h.blankBatchName} → ${h.sampleBatchName}</div>
        <span class="history-model blank-history-model">${matchStrategyLabels[h.matchStrategy] || h.matchStrategy}</span>
        <div class="history-meta">
          <span>匹配 ${h.stats.matchedCount}/${h.stats.sampleCount} 点</span>
          <span>${new Date(h.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div class="history-actions">
          <button class="btn-load" onclick="loadBlankHistoryItem('${h.id}')">查看</button>
          <button class="btn-delete" onclick="deleteBlankHistoryItem('${h.id}')">删除</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('加载空白扣除历史失败:', err);
  }
}

async function loadBlankHistoryItem(id) {
  try {
    const res = await fetch(`/api/blank-history/${id}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    document.getElementById('blankBatchName').value = data.blankBatchName;
    document.getElementById('sampleBatchName').value = data.sampleBatchName;
    document.querySelector(`input[name="matchStrategy"][value="${data.matchStrategy}"]`).checked = true;
    if (data.tolerance) {
      document.getElementById('toleranceValue').value = data.tolerance;
    }
    toggleToleranceInput();

    setBlankTableData(data.blankPoints);
    setSampleTableData(data.samplePoints);
    displayBlankResult(data);
    switchLeftTab('blank');
    switchCenterCharts('blank');

    showToast('已加载空白扣除记录', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteBlankHistoryItem(id) {
  if (!confirm('确定删除这条空白扣除记录吗？')) return;
  try {
    const res = await fetch(`/api/blank-history/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
    showToast('已删除', 'success');
    loadBlankHistory();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function switchLeftTab(tab) {
  currentLeftTab = tab;
  const tabBtns = document.querySelectorAll('.left-tab-btn');
  tabBtns.forEach(b => b.classList.toggle('active', b.dataset.leftTab === tab));
  document.getElementById('left-tab-fitting').style.display = tab === 'fitting' ? 'block' : 'none';
  document.getElementById('left-tab-blank').style.display = tab === 'blank' ? 'block' : 'none';

  if (tab === 'blank' && !blankCompareChart) {
    initBlankCharts();
  }
}

function switchCenterCharts(mode) {
  document.getElementById('fittingCharts').style.display = mode === 'fitting' ? 'grid' : 'none';
  document.getElementById('blankCharts').style.display = mode === 'blank' ? 'grid' : 'none';

  if (mode === 'blank' && !blankCompareChart) {
    initBlankCharts();
  }
}

function toggleToleranceInput() {
  const strategy = document.querySelector('input[name="matchStrategy"]:checked').value;
  const toleranceInput = document.getElementById('toleranceInput');
  toleranceInput.style.display = strategy === 'nearest' ? 'flex' : 'none';
}

function initLeftTabs() {
  const tabBtns = document.querySelectorAll('.left-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.leftTab;
      switchLeftTab(tab);
      switchCenterCharts(tab);
      if (tab === 'fitting') {
        document.getElementById('outliersSection').style.display = currentResultId ? 'block' : 'none';
        document.getElementById('unmatchedSection').style.display = 'none';
      } else {
        document.getElementById('outliersSection').style.display = 'none';
        document.getElementById('unmatchedSection').style.display = currentBlankResult && (currentBlankResult.stats.unmatchedBlankCount > 0 || currentBlankResult.stats.unmatchedSampleCount > 0) ? 'block' : 'none';
      }
    });
  });
}

function initTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      document.getElementById('tab-history').style.display = tab === 'history' ? 'block' : 'none';
      document.getElementById('tab-blank-history').style.display = tab === 'blank-history' ? 'block' : 'none';
      document.getElementById('tab-datasets').style.display = tab === 'datasets' ? 'block' : 'none';
    });
  });
}

function initEventListeners() {
  document.getElementById('addRowBtn').addEventListener('click', () => {
    addDataRow();
    markDirty();
  });
  document.getElementById('clearDataBtn').addEventListener('click', () => {
    if (confirm('确定清空所有数据吗？')) clearDataTable();
  });
  document.getElementById('loadSampleBtn').addEventListener('click', loadSampleData);
  document.getElementById('fitBtn').addEventListener('click', performFit);
  document.getElementById('saveDatasetBtn').addEventListener('click', saveCurrentDataset);
  document.getElementById('updateDatasetBtn').addEventListener('click', updateCurrentDataset);
  document.getElementById('datasetName').addEventListener('input', markDirty);

  document.getElementById('addBlankRowBtn').addEventListener('click', () => {
    addBlankRow();
  });
  document.getElementById('clearBlankBtn').addEventListener('click', () => {
    if (confirm('确定清空空白组数据吗？')) clearBlankTable();
  });
  document.getElementById('loadBlankSampleBtn').addEventListener('click', loadBlankSampleData);

  document.getElementById('addSampleRowBtn').addEventListener('click', () => {
    addSampleRow();
  });
  document.getElementById('clearSampleBtn').addEventListener('click', () => {
    if (confirm('确定清空样品组数据吗？')) clearSampleTable();
  });
  document.getElementById('loadSampleSampleBtn').addEventListener('click', loadSampleSampleData);

  document.querySelectorAll('input[name="matchStrategy"]').forEach(radio => {
    radio.addEventListener('change', toggleToleranceInput);
  });

  document.getElementById('blankSubtractBtn').addEventListener('click', performBlankSubtract);
  document.getElementById('fitCorrectedBtn').addEventListener('click', fitWithCorrectedData);
}

function init() {
  initCharts();
  initTabs();
  initLeftTabs();
  initEventListeners();
  clearDataTable();
  clearBlankTable();
  clearSampleTable();
  loadHistory();
  loadBlankHistory();
  loadDatasets();
  updateDatasetButtons();
  toggleToleranceInput();
}

document.addEventListener('DOMContentLoaded', init);
