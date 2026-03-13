function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function calculateProductivityScore(categoryTotals) {
  const productive = categoryTotals.productive || 0;
  const neutral = categoryTotals.neutral || 0;
  const distracting = categoryTotals.distracting || 0;
  const total = productive + neutral + distracting;

  if (total === 0) return 0;
  return Math.round((productive / total) * 100);
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function updateFocusButton(isOn) {
  const button = document.getElementById("focus-toggle-btn");

  if (isOn) {
    button.textContent = "Focus Mode: ON";
    button.style.background = "#16a34a";
    button.style.color = "white";
  } else {
    button.textContent = "Focus Mode: OFF";
    button.style.background = "#dc2626";
    button.style.color = "white";
  }
}

function loadFocusMode() {
  chrome.storage.local.get(["focusMode"], (result) => {
    const isOn = result.focusMode === true;
    updateFocusButton(isOn);
  });
}

function setupFocusToggle() {
  const button = document.getElementById("focus-toggle-btn");

  button.addEventListener("click", () => {
    chrome.storage.local.get(["focusMode"], (result) => {
      const currentValue = result.focusMode === true;
      const newValue = !currentValue;

      chrome.storage.local.set({ focusMode: newValue }, () => {
        updateFocusButton(newValue);
      });
    });
  });
}

function setupAllowFiveMinutesButton() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const currentTab = tabs[0];
    const existingButton = document.getElementById("allow-five-btn");

    if (!currentTab || !currentTab.url) {
      if (existingButton) existingButton.remove();
      return;
    }

    const domain = getDomain(currentTab.url);

    const distractingSites = [
      "youtube.com",
      "instagram.com",
      "facebook.com",
      "reddit.com",
      "x.com",
      "twitter.com",
      "netflix.com",
      "primevideo.com",
      "hotstar.com",
      "snapchat.com"
    ];

    if (!domain || !distractingSites.includes(domain)) {
      if (existingButton) existingButton.remove();
      return;
    }

    if (!existingButton) {
      const container = document.querySelector(".container");
      const button = document.createElement("button");
      button.id = "allow-five-btn";
      button.textContent = `Allow ${domain} for 5 Minutes`;
      button.style.width = "100%";
      button.style.padding = "10px";
      button.style.border = "none";
      button.style.borderRadius = "8px";
      button.style.cursor = "pointer";
      button.style.fontWeight = "bold";
      button.style.background = "#2563eb";
      button.style.color = "white";
      button.style.marginBottom = "16px";

      container.insertBefore(button, document.querySelector(".score-card"));

      button.addEventListener("click", () => {
        chrome.storage.local.get(["temporaryAllowances"], (result) => {
          const temporaryAllowances = result.temporaryAllowances || {};
          temporaryAllowances[domain] = Date.now() + 5 * 60 * 1000;

          chrome.storage.local.set({ temporaryAllowances }, () => {
            button.textContent = `${domain} allowed for 5 minutes`;
            button.disabled = true;
            button.style.background = "#16a34a";
          });
        });
      });
    }
  });
}

function loadActivityData() {
  const activityList = document.getElementById("activity-list");
  const productivityScore = document.getElementById("productivity-score");
  const productiveTime = document.getElementById("productive-time");
  const neutralTime = document.getElementById("neutral-time");
  const distractingTime = document.getElementById("distracting-time");

  chrome.storage.local.get(["activityLog", "categoryTotals"], (result) => {
    const activityLog = result.activityLog || {};
    const categoryTotals = result.categoryTotals || {
      productive: 0,
      neutral: 0,
      distracting: 0
    };

    productiveTime.textContent = formatDuration(categoryTotals.productive || 0);
    neutralTime.textContent = formatDuration(categoryTotals.neutral || 0);
    distractingTime.textContent = formatDuration(categoryTotals.distracting || 0);

    const score = calculateProductivityScore(categoryTotals);
    productivityScore.textContent = `${score}%`;

    activityList.innerHTML = "";

    const entries = Object.entries(activityLog).sort((a, b) => {
      const aTime = typeof a[1] === "number" ? a[1] : (a[1].time || 0);
      const bTime = typeof b[1] === "number" ? b[1] : (b[1].time || 0);
      return bTime - aTime;
    });

    if (entries.length === 0) {
      activityList.innerHTML = `<li class="empty-state">No activity tracked yet</li>`;
      return;
    }

    entries.forEach(([domain, data]) => {
      const time = typeof data === "number" ? data : (data.time || 0);
      const category = typeof data === "number" ? "unknown" : (data.category || "neutral");

      const li = document.createElement("li");
      li.innerHTML = `
        <div>
          <div class="site-name">${domain}</div>
          <div class="site-meta">${category}</div>
        </div>
        <div>${formatDuration(time)}</div>
      `;

      activityList.appendChild(li);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  loadFocusMode();
  setupFocusToggle();
  setupAllowFiveMinutesButton();
  loadActivityData();

  const openDashboardBtn = document.getElementById("open-dashboard-btn");

if (openDashboardBtn) {
  openDashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("./dashboard/dashboard.html")
    });
  });
 }
});