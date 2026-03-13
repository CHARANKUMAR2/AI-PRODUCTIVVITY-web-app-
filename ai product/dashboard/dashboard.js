function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function calculateProductivityScore(categoryTotals) {
  const productive = categoryTotals.productive || 0;
  const neutral = categoryTotals.neutral || 0;
  const distracting = categoryTotals.distracting || 0;
  const total = productive + neutral + distracting;

  if (total === 0) return 0;
  return Math.round((productive / total) * 100);
}

function getCategoryColorClass(category) {
  if (category === "productive") return "productive";
  if (category === "distracting") return "distracting";
  return "neutral";
}

function normalizeDomain(domain) {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

function renderStats(categoryTotals, focusMode) {
  const score = calculateProductivityScore(categoryTotals);

  document.getElementById("productivity-score").textContent = `${score}%`;
  document.getElementById("score-badge").textContent = `${score}%`;
  document.getElementById("productive-time").textContent = formatDuration(categoryTotals.productive || 0);
  document.getElementById("neutral-time").textContent = formatDuration(categoryTotals.neutral || 0);
  document.getElementById("distracting-time").textContent = formatDuration(categoryTotals.distracting || 0);

  const chip = document.getElementById("focus-mode-chip");
  chip.textContent = `Focus Mode: ${focusMode ? "ON" : "OFF"}`;
  chip.style.background = focusMode ? "#ccfbf1" : "#fee2e2";
  chip.style.color = focusMode ? "#0f766e" : "#b91c1c";
}

function renderDonut(categoryTotals) {
  const productive = categoryTotals.productive || 0;
  const neutral = categoryTotals.neutral || 0;
  const distracting = categoryTotals.distracting || 0;
  const total = productive + neutral + distracting;

  const donut = document.getElementById("donut-chart");

  if (total === 0) {
    donut.style.background = "conic-gradient(#cbd5e1 0deg 360deg)";
    return;
  }

  const productiveDeg = Math.round((productive / total) * 360);
  const neutralDeg = Math.round((neutral / total) * 360);
  const distractingDeg = 360 - productiveDeg - neutralDeg;

  donut.style.background = `conic-gradient(
    #14b8a6 0deg ${productiveDeg}deg,
    #3b82f6 ${productiveDeg}deg ${productiveDeg + neutralDeg}deg,
    #ef4444 ${productiveDeg + neutralDeg}deg ${productiveDeg + neutralDeg + distractingDeg}deg
  )`;
}

function renderTopSites(activityLog) {
  const container = document.getElementById("top-sites-list");
  container.innerHTML = "";

  const entries = Object.entries(activityLog)
    .map(([domain, data]) => ({
      domain,
      time: typeof data === "number" ? data : (data.time || 0),
      category: typeof data === "number" ? "neutral" : (data.category || "neutral")
    }))
    .sort((a, b) => b.time - a.time)
    .slice(0, 10);

  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-state">No site data yet.</div>`;
    return;
  }

  const maxTime = entries[0].time || 1;

  entries.forEach((entry) => {
    const barItem = document.createElement("div");
    barItem.className = "bar-item";

    const widthPercent = Math.max(8, Math.round((entry.time / maxTime) * 100));

    barItem.innerHTML = `
      <div class="bar-label">${entry.domain}</div>
      <div class="bar-track">
        <div class="bar-fill ${getCategoryColorClass(entry.category)}" style="width:${widthPercent}%"></div>
      </div>
      <div class="bar-value">${formatDuration(entry.time)}</div>
    `;

    container.appendChild(barItem);
  });
}

function renderActivityTable(activityLog) {
  const tbody = document.getElementById("activity-table-body");
  tbody.innerHTML = "";

  const entries = Object.entries(activityLog)
    .map(([domain, data]) => ({
      domain,
      time: typeof data === "number" ? data : (data.time || 0),
      category: typeof data === "number" ? "neutral" : (data.category || "neutral")
    }))
    .sort((a, b) => b.time - a.time);

  if (entries.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="3" class="empty-state">No activity tracked yet.</td>
      </tr>
    `;
    return;
  }

  entries.forEach((entry) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${entry.domain}</td>
      <td>
        <span class="category-pill ${getCategoryColorClass(entry.category)}">
          ${entry.category}
        </span>
      </td>
      <td>${formatDuration(entry.time)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function updateSessionLabel(sessionId, label) {
  chrome.storage.local.get(["sessionLog"], (result) => {
    const sessionLog = result.sessionLog || [];
    const index = sessionLog.findIndex((session) => session.sessionId === sessionId);

    if (index === -1) return;

    sessionLog[index].manualLabel = label;

    chrome.storage.local.set({ sessionLog }, () => {
      loadDashboardData();
    });
  });
}

function renderSessionHistory(sessionLog) {
  const tbody = document.getElementById("session-history-body");
  tbody.innerHTML = "";

  const sessions = (sessionLog || []).slice(0, 20);

  if (sessions.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="empty-state">No session history yet.</td>
      </tr>
    `;
    return;
  }

  sessions.forEach((session) => {
    const manualLabel = session.manualLabel || null;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${session.domain || "-"}</td>
      <td class="title-cell" title="${(session.title || "").replace(/"/g, "&quot;")}">
        ${session.title || "-"}
      </td>
      <td>
        <span class="category-pill ${getCategoryColorClass(session.category)}">
          ${session.category || "neutral"}
        </span>
      </td>
      <td>
        <span class="focus-session-chip ${session.focusMode ? "on" : "off"}">
          ${session.focusMode ? "ON" : "OFF"}
        </span>
      </td>
      <td>${formatDuration(session.durationMs || 0)}</td>
      <td>
        ${
          manualLabel
            ? `<span class="label-pill ${getCategoryColorClass(manualLabel)}">${manualLabel}</span>`
            : `<span class="label-pill empty">Unlabeled</span>`
        }
      </td>
      <td>
        <div class="session-actions">
          <button class="session-label-btn productive" data-session-id="${session.sessionId}" data-label="productive">Productive</button>
          <button class="session-label-btn neutral" data-session-id="${session.sessionId}" data-label="neutral">Neutral</button>
          <button class="session-label-btn distracting" data-session-id="${session.sessionId}" data-label="distracting">Distracting</button>
          <button class="session-label-btn clear" data-session-id="${session.sessionId}" data-label="">Clear</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll(".session-label-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const sessionId = button.dataset.sessionId;
      const label = button.dataset.label || null;
      updateSessionLabel(sessionId, label);
    });
  });
}

function renderCustomRules(customRules) {
  const container = document.getElementById("custom-rules-list");
  container.innerHTML = "";

  const entries = Object.entries(customRules || {}).sort((a, b) => a[0].localeCompare(b[0]));

  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-state">No custom rules added yet.</div>`;
    return;
  }

  entries.forEach(([domain, category]) => {
    const item = document.createElement("div");
    item.className = "rule-item";

    item.innerHTML = `
      <div class="rule-info">
        <div class="rule-domain">${domain}</div>
        <div>
          <span class="category-pill ${getCategoryColorClass(category)}">${category}</span>
        </div>
      </div>
      <div class="rule-actions">
        <button class="delete-rule-btn" data-domain="${domain}">Delete</button>
      </div>
    `;

    container.appendChild(item);
  });

  container.querySelectorAll(".delete-rule-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const domain = button.dataset.domain;

      chrome.storage.local.get(["customRules"], (result) => {
        const customRules = result.customRules || {};
        delete customRules[domain];

        chrome.storage.local.set({ customRules }, () => {
          loadDashboardData();
        });
      });
    });
  });
}

function renderLabelAnalytics(sessionLog) {
  const sessions = (sessionLog || []).filter((session) => session.manualLabel);

  const total = sessions.length;
  const productive = sessions.filter((s) => s.manualLabel === "productive").length;
  const neutral = sessions.filter((s) => s.manualLabel === "neutral").length;
  const distracting = sessions.filter((s) => s.manualLabel === "distracting").length;

  document.getElementById("labeled-total").textContent = total;
  document.getElementById("labeled-productive").textContent = productive;
  document.getElementById("labeled-neutral").textContent = neutral;
  document.getElementById("labeled-distracting").textContent = distracting;

  const productiveDomainCounts = {};
  const distractingDomainCounts = {};

  sessions.forEach((session) => {
    const domain = session.domain || "unknown";

    if (session.manualLabel === "productive") {
      productiveDomainCounts[domain] = (productiveDomainCounts[domain] || 0) + 1;
    }

    if (session.manualLabel === "distracting") {
      distractingDomainCounts[domain] = (distractingDomainCounts[domain] || 0) + 1;
    }
  });

  renderInsightList("top-productive-domains", productiveDomainCounts, "No productive labels yet.");
  renderInsightList("top-distracting-domains", distractingDomainCounts, "No distracting labels yet.");
}

function renderInsightList(containerId, countsObject, emptyMessage) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  const entries = Object.entries(countsObject)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-state">${emptyMessage}</div>`;
    return;
  }

  entries.forEach(([domain, count]) => {
    const item = document.createElement("div");
    item.className = "insight-item";
    item.innerHTML = `
      <div class="insight-domain">${domain}</div>
      <div class="insight-count">${count} labels</div>
    `;
    container.appendChild(item);
  });
}

function loadDashboardData() {
  chrome.storage.local.get(
    ["activityLog", "categoryTotals", "focusMode", "customRules", "sessionLog"],
    (result) => {
      const activityLog = result.activityLog || {};
      const categoryTotals = result.categoryTotals || {
        productive: 0,
        neutral: 0,
        distracting: 0
      };
      const focusMode = result.focusMode === true;
      const customRules = result.customRules || {};
      const sessionLog = result.sessionLog || [];

      renderStats(categoryTotals, focusMode);
      renderDonut(categoryTotals);
      renderTopSites(activityLog);
      renderActivityTable(activityLog);
      renderSessionHistory(sessionLog);
      renderCustomRules(customRules);
      renderLabelAnalytics(sessionLog);
    }
  );
}

function setupFocusToggle() {
  const button = document.getElementById("toggle-focus-btn");

  button.addEventListener("click", () => {
    chrome.storage.local.get(["focusMode"], (result) => {
      const current = result.focusMode === true;
      chrome.storage.local.set({ focusMode: !current }, () => {
        loadDashboardData();
      });
    });
  });
}

function setupRuleForm() {
  const saveButton = document.getElementById("save-rule-btn");
  const domainInput = document.getElementById("rule-domain-input");
  const categorySelect = document.getElementById("rule-category-select");

  saveButton.addEventListener("click", () => {
    const rawDomain = domainInput.value;
    const domain = normalizeDomain(rawDomain);
    const category = categorySelect.value;

    if (!domain) {
      alert("Please enter a valid domain.");
      return;
    }

    chrome.storage.local.get(["customRules"], (result) => {
      const customRules = result.customRules || {};
      customRules[domain] = category;

      chrome.storage.local.set({ customRules }, () => {
        domainInput.value = "";
        categorySelect.value = "productive";
        loadDashboardData();
      });
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupFocusToggle();
  setupRuleForm();
  loadDashboardData();
});