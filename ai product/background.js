const TRACK_INTERVAL_MINUTES = 0.5; // 30 seconds
const MAX_SESSION_LOGS = 300;

const SITE_CATEGORIES = {
  productive: [
    "github.com",
    "leetcode.com",
    "stackoverflow.com",
    "developer.mozilla.org",
    "developer.chrome.com",
    "docs.google.com",
    "chatgpt.com",
    "openai.com",
    "claude.ai",
    "vercel.com",
    "supabase.com",
    "figma.com",
    "notion.so",
    "notion.site"
  ],
  distracting: [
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
  ]
};

const overlayShownForTab = {};

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function getDefaultCategory(domain) {
  if (!domain) return "neutral";
  if (SITE_CATEGORIES.productive.includes(domain)) return "productive";
  if (SITE_CATEGORIES.distracting.includes(domain)) return "distracting";
  return "neutral";
}

function getCategory(domain, callback) {
  chrome.storage.local.get(["customRules"], (result) => {
    const customRules = result.customRules || {};

    if (customRules[domain]) {
      callback(customRules[domain]);
      return;
    }

    callback(getDefaultCategory(domain));
  });
}

function isTrackableWebUrl(url) {
  if (!url) return false;

  return !(
    url.startsWith("chrome://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("chrome-extension://")
  );
}

function getFocusMode(callback) {
  chrome.storage.local.get(["focusMode"], (result) => {
    callback(result.focusMode === true);
  });
}

function saveTrackedTime(domain, durationMs, category) {
  if (!domain || durationMs <= 0) return;

  chrome.storage.local.get(["activityLog", "categoryTotals"], (result) => {
    const activityLog = result.activityLog || {};
    const categoryTotals = result.categoryTotals || {
      productive: 0,
      neutral: 0,
      distracting: 0
    };

    if (!activityLog[domain]) {
      activityLog[domain] = {
        time: 0,
        category: category
      };
    }

    activityLog[domain].time += durationMs;
    activityLog[domain].category = category;
    categoryTotals[category] = (categoryTotals[category] || 0) + durationMs;

    chrome.storage.local.set({ activityLog, categoryTotals });
  });
}

function saveLastProductivePage(url, domain) {
  chrome.storage.local.set({
    lastProductivePage: {
      url,
      domain,
      timestamp: Date.now()
    }
  });
}

function redirectToLastProductivePage(tabId, currentUrl) {
  chrome.storage.local.get(["lastProductivePage"], (result) => {
    const lastPage = result.lastProductivePage;

    if (!lastPage || !lastPage.url) {
      console.log("No last productive page found");
      return;
    }

    if (lastPage.url === currentUrl) {
      console.log("Already on last productive page");
      return;
    }

    chrome.tabs.update(tabId, { url: lastPage.url }, () => {
      if (chrome.runtime.lastError) {
        console.error("tabs.update error:", chrome.runtime.lastError.message);
      }
    });
  });
}

function isFocusModeEnabled(callback) {
  chrome.storage.local.get(["focusMode"], (result) => {
    callback(result.focusMode === true);
  });
}

function showDistractionOverlay(tabId, url) {
  if (!url || !isTrackableWebUrl(url)) return;
  if (overlayShownForTab[tabId] === url) return;

  chrome.tabs.sendMessage(tabId, { type: "SHOW_OVERLAY" }, () => {
    if (chrome.runtime.lastError) {
      const msg = chrome.runtime.lastError.message || "";

      if (
        msg.includes("Receiving end does not exist") ||
        msg.includes("The message port closed") ||
        msg.includes("No tab with id") ||
        msg.includes("Frame with ID 0 was removed")
      ) {
        return;
      }

      console.error("Overlay message error:", msg);
      return;
    }

    overlayShownForTab[tabId] = url;
  });
}

function getActiveTab(callback) {
  chrome.windows.getLastFocused({ populate: true }, (window) => {
    if (chrome.runtime.lastError || !window || !window.focused) {
      callback(null);
      return;
    }

    const activeTab = (window.tabs || []).find((tab) => tab.active);
    callback(activeTab || null);
  });
}

function generateSessionId() {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `sess_${Date.now()}_${randomPart}`;
}

function getDateParts(timestamp) {
  const date = new Date(timestamp);

  return {
    startHour: date.getHours(),
    dayOfWeek: date.toLocaleDateString(undefined, { weekday: "long" }),
    calendarDate: date.toISOString().slice(0, 10)
  };
}

function appendSessionLog(session) {
  chrome.storage.local.get(["sessionLog"], (result) => {
    const sessionLog = result.sessionLog || [];
    sessionLog.unshift(session);

    if (sessionLog.length > MAX_SESSION_LOGS) {
      sessionLog.length = MAX_SESSION_LOGS;
    }

    chrome.storage.local.set({ sessionLog });
  });
}

function finalizeCurrentSession(reason, callback = () => {}) {
  chrome.storage.local.get(["currentSession"], (result) => {
    const currentSession = result.currentSession;

    if (!currentSession) {
      callback();
      return;
    }

    const endTime = Date.now();
    const durationMs = endTime - currentSession.startTime;

    if (durationMs < 2000) {
      chrome.storage.local.remove("currentSession", () => callback());
      return;
    }

    const endDateObj = new Date(endTime);

    const finalSession = {
      ...currentSession,
      endTime,
      durationMs,
      endReason: reason,
      endDate: endDateObj.toISOString().slice(0, 10)
    };

    appendSessionLog(finalSession);

    chrome.storage.local.remove("currentSession", () => {
      callback();
    });
  });
}

function startNewSessionFromTab(tab, callback = () => {}) {
  if (!tab || !tab.url || !isTrackableWebUrl(tab.url)) {
    chrome.storage.local.remove("currentSession", () => callback());
    return;
  }

  const domain = getDomain(tab.url);
  if (!domain) {
    chrome.storage.local.remove("currentSession", () => callback());
    return;
  }

  getCategory(domain, (category) => {
    getFocusMode((focusMode) => {
      const now = Date.now();
      const dateParts = getDateParts(now);

      const session = {
        sessionId: generateSessionId(),
        domain,
        url: tab.url,
        title: tab.title || domain,
        category,
        manualLabel: null,
        focusMode,
        startTime: now,
        tabId: tab.id,
        startHour: dateParts.startHour,
        dayOfWeek: dateParts.dayOfWeek,
        startDate: dateParts.calendarDate
      };

      chrome.storage.local.set({ currentSession: session }, () => {
        if (category === "productive") {
          saveLastProductivePage(tab.url, domain);
        }
        callback();
      });
    });
  });
}

function syncSessionWithActiveTab(trigger = "unknown") {
  getActiveTab((activeTab) => {
    chrome.storage.local.get(["currentSession"], (result) => {
      const currentSession = result.currentSession;

      if (!activeTab || !activeTab.url || !isTrackableWebUrl(activeTab.url)) {
        finalizeCurrentSession(`no-active-tab:${trigger}`);
        return;
      }

      const activeDomain = getDomain(activeTab.url);
      const activeUrl = activeTab.url;
      const activeTitle = activeTab.title || activeDomain || "Unknown";

      if (!currentSession) {
        startNewSessionFromTab(activeTab);
        return;
      }

      const sameSession =
        currentSession.tabId === activeTab.id &&
        currentSession.url === activeUrl &&
        currentSession.title === activeTitle;

      if (sameSession) {
        return;
      }

      finalizeCurrentSession(`switch:${trigger}`, () => {
        startNewSessionFromTab(activeTab);
      });
    });
  });
}

function trackActiveTabTotals() {
  getActiveTab((activeTab) => {
    if (!activeTab || !activeTab.url || !isTrackableWebUrl(activeTab.url)) return;

    const domain = getDomain(activeTab.url);
    if (!domain) return;

    getCategory(domain, (category) => {
      if (category === "productive") {
        saveLastProductivePage(activeTab.url, domain);
      }

      const durationMs = TRACK_INTERVAL_MINUTES * 60 * 1000;
      saveTrackedTime(domain, durationMs, category);
    });
  });
}

function migrateSessionLogIfNeeded(callback = () => {}) {
  chrome.storage.local.get(["sessionLog"], (result) => {
    const sessionLog = result.sessionLog || [];
    let changed = false;

    const migrated = sessionLog.map((session) => {
      let updated = { ...session };

      if (!updated.sessionId) {
        updated.sessionId = generateSessionId();
        changed = true;
      }

      if (typeof updated.manualLabel === "undefined") {
        updated.manualLabel = null;
        changed = true;
      }

      if (
        updated.startTime &&
        (typeof updated.startHour === "undefined" ||
          !updated.dayOfWeek ||
          !updated.startDate)
      ) {
        const parts = getDateParts(updated.startTime);
        updated.startHour = parts.startHour;
        updated.dayOfWeek = parts.dayOfWeek;
        updated.startDate = parts.calendarDate;
        changed = true;
      }

      if (updated.endTime && !updated.endDate) {
        updated.endDate = new Date(updated.endTime).toISOString().slice(0, 10);
        changed = true;
      }

      return updated;
    });

    if (!changed) {
      callback();
      return;
    }

    chrome.storage.local.set({ sessionLog: migrated }, () => callback());
  });
}

function initializeAlarm() {
  chrome.alarms.create("trackTime", {
    periodInMinutes: TRACK_INTERVAL_MINUTES
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(
    ["focusMode", "customRules", "sessionLog"],
    (result) => {
      const updates = {};

      if (typeof result.focusMode === "undefined") updates.focusMode = false;
      if (typeof result.customRules === "undefined") updates.customRules = {};
      if (typeof result.sessionLog === "undefined") updates.sessionLog = [];

      chrome.storage.local.set(updates, () => {
        migrateSessionLogIfNeeded(() => {
          initializeAlarm();
          syncSessionWithActiveTab("installed");
        });
      });
    }
  );
});

chrome.runtime.onStartup.addListener(() => {
  migrateSessionLogIfNeeded(() => {
    initializeAlarm();
    syncSessionWithActiveTab("startup");
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "trackTime") {
    trackActiveTabTotals();
    syncSessionWithActiveTab("alarm");
  }
});

chrome.tabs.onActivated.addListener(() => {
  syncSessionWithActiveTab("tab-activated");
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading") {
    delete overlayShownForTab[tabId];
  }

  if (!tab || !tab.url || !isTrackableWebUrl(tab.url)) return;
  if (changeInfo.status !== "complete") return;

  const domain = getDomain(tab.url);
  if (!domain) return;

  getCategory(domain, (category) => {
    if (category === "productive") {
      saveLastProductivePage(tab.url, domain);
    }

    if (category === "distracting") {
      isFocusModeEnabled((focusModeEnabled) => {
        if (!focusModeEnabled) return;

        setTimeout(() => {
          showDistractionOverlay(tabId, tab.url);
        }, 300);
      });
    }

    syncSessionWithActiveTab("tab-updated");
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  delete overlayShownForTab[tabId];
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    finalizeCurrentSession("window-blur");
    return;
  }

  syncSessionWithActiveTab("window-focus");
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "GO_BACK_TO_WORK") {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      const activeTab = tabs[0];

      if (!activeTab || !activeTab.id) {
        sendResponse({ success: false, error: "No active tab found" });
        return;
      }

      redirectToLastProductivePage(
        activeTab.id,
        message.currentUrl || activeTab.url
      );
      sendResponse({ success: true });
    });

    return true;
  }
});

migrateSessionLogIfNeeded(() => {
  initializeAlarm();
  syncSessionWithActiveTab("bootstrap");
});