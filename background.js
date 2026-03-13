chrome.runtime.onInstalled.addListener(async () => {
  const defaults = {
    settings: {
      sellerCity: "",
      ctaStyle: "availability",
      includePaymentCTA: false,
      includeTradeCTA: false,
      preferredTone: "friendly",
      titleStyle: "clean"
    }
  };

  const current = await chrome.storage.local.get("settings");
  if (!current.settings) {
    await chrome.storage.local.set(defaults);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OPEN_FACEBOOK_CREATE") {
    chrome.tabs.create({ url: "https://www.facebook.com/marketplace/create/vehicle" }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});
