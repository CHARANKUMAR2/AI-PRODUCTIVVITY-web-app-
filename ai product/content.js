(function () {
  const DEFAULT_PRODUCTIVE = [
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
  ];

  const DEFAULT_DISTRACTING = [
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

  function getDomain(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }

  function getDefaultCategory(domain) {
    if (!domain) return "neutral";
    if (DEFAULT_PRODUCTIVE.includes(domain)) return "productive";
    if (DEFAULT_DISTRACTING.includes(domain)) return "distracting";
    return "neutral";
  }

  function showOverlay() {
    if (document.getElementById("ai-productivity-overlay")) return;

    const currentUrl = window.location.href;

    const overlay = document.createElement("div");
    overlay.id = "ai-productivity-overlay";
    overlay.style.position = "fixed";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.width = "100vw";
    overlay.style.height = "100vh";
    overlay.style.background = "rgba(0, 0, 0, 0.65)";
    overlay.style.zIndex = "999999";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";

    const box = document.createElement("div");
    box.style.width = "400px";
    box.style.maxWidth = "90%";
    box.style.background = "#ffffff";
    box.style.borderRadius = "16px";
    box.style.padding = "24px";
    box.style.boxShadow = "0 20px 50px rgba(0,0,0,0.25)";
    box.style.fontFamily = "Arial, sans-serif";
    box.style.textAlign = "center";

    const title = document.createElement("h2");
    title.textContent = "Stay Focused";
    title.style.margin = "0 0 12px";
    title.style.fontSize = "24px";
    title.style.color = "#111827";

    const text = document.createElement("p");
    text.textContent = "This site is marked as distracting. What do you want to do?";
    text.style.margin = "0 0 20px";
    text.style.fontSize = "14px";
    text.style.lineHeight = "1.5";
    text.style.color = "#4b5563";

    const backButton = document.createElement("button");
    backButton.textContent = "Go Back to Work";
    backButton.style.width = "100%";
    backButton.style.padding = "12px";
    backButton.style.marginBottom = "10px";
    backButton.style.border = "none";
    backButton.style.borderRadius = "10px";
    backButton.style.background = "#dc2626";
    backButton.style.color = "white";
    backButton.style.fontWeight = "bold";
    backButton.style.cursor = "pointer";

    const allowButton = document.createElement("button");
    allowButton.textContent = "Allow for Now";
    allowButton.style.width = "100%";
    allowButton.style.padding = "12px";
    allowButton.style.border = "none";
    allowButton.style.borderRadius = "10px";
    allowButton.style.background = "#2563eb";
    allowButton.style.color = "white";
    allowButton.style.fontWeight = "bold";
    allowButton.style.cursor = "pointer";

    backButton.addEventListener("click", () => {
      chrome.runtime.sendMessage({
        type: "GO_BACK_TO_WORK",
        currentUrl
      });
    });

    allowButton.addEventListener("click", () => {
      overlay.remove();
      sessionStorage.setItem("ai_allow_for_now", window.location.hostname);
    });

    box.appendChild(title);
    box.appendChild(text);
    box.appendChild(backButton);
    box.appendChild(allowButton);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  function shouldSkipForNow(domain) {
    const allowed = sessionStorage.getItem("ai_allow_for_now");
    return allowed && allowed === window.location.hostname;
  }

  function runOverlayCheck() {
    const domain = getDomain(window.location.href);
    if (!domain) return;

    chrome.storage.local.get(["focusMode", "customRules"], (result) => {
      const focusMode = result.focusMode === true;
      const customRules = result.customRules || {};

      if (!focusMode) return;
      if (shouldSkipForNow(domain)) return;

      const category = customRules[domain] || getDefaultCategory(domain);

      if (category === "distracting") {
        showOverlay();
      }
    });
  }

  // First run
  runOverlayCheck();

  // Also support SPA-like sites by checking on URL changes
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(runOverlayCheck, 300);
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
})();