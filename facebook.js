(function () {
  const TARGET = "facebook.com/marketplace/create/vehicle";

  if (!location.href.includes(TARGET)) {
    return;
  }

  initAutofill();

  async function initAutofill() {
    appendLog("Facebook vehicle create page detected.");

    const stored = await chrome.storage.local.get("draft");
    const draft = stored.draft;

    if (!draft) {
      appendLog("No draft found in storage.");
      return;
    }

    const retries = [600, 1200, 2200, 4000, 6000];
    for (const delay of retries) {
      await wait(delay);
      tryFill(draft);
    }

    const observer = new MutationObserver(() => tryFill(draft));
    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => observer.disconnect(), 15000);
  }

  function tryFill(draft) {
    const titleResult = fillTextInput(["input[aria-label*='Title' i]", "input[name='title']", "input[type='text']"], draft.title, "title");
    const priceResult = fillTextInput(["input[aria-label*='Price' i]", "input[name='price']"], draft.price, "price");
    const mileageResult = fillTextInput(["input[aria-label*='Mileage' i]", "input[name*='mile' i]"], draft.mileage, "mileage");

    const descResult = fillDescription(draft.description);

    if (titleResult || priceResult || mileageResult || descResult) {
      appendLog("Autofill pass completed.");
    }

    fillSimpleSelect("Make", draft.make);
    fillSimpleSelect("Model", draft.model);
    fillSimpleSelect("Year", draft.year);
    fillSimpleSelect("Vehicle condition", "Used");

    if (Array.isArray(draft.images) && draft.images.length) {
      tryImageUpload(draft.images).catch(() => {
        appendLog("Image upload attempt failed; manual upload may be needed.");
      });
    }
  }

  function fillTextInput(selectors, value, label) {
    if (!value) return false;
    for (const selector of selectors) {
      const input = document.querySelector(selector);
      if (!input) continue;
      setNativeValue(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      appendLog(`Filled ${label}.`);
      return true;
    }

    return false;
  }

  function fillDescription(value) {
    if (!value) return false;

    const area =
      document.querySelector("textarea[aria-label*='Description' i]") ||
      document.querySelector("textarea[name*='description' i]") ||
      document.querySelector("[contenteditable='true'][aria-label*='Description' i]");

    if (!area) return false;

    if (area.tagName.toLowerCase() === "textarea") {
      setNativeValue(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
      area.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      area.focus();
      document.execCommand("selectAll", false, null);
      document.execCommand("insertText", false, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    }

    appendLog("Filled description.");
    return true;
  }

  function fillSimpleSelect(labelText, value) {
    if (!value) return;

    const labels = [...document.querySelectorAll("span, label, div")].filter((el) =>
      el.textContent?.trim().toLowerCase() === labelText.toLowerCase()
    );

    if (!labels.length) return;

    // Keep this safe and conservative: only log potential match without aggressive click automation.
    appendLog(`Detected ${labelText} field; manual review may still be needed.`);
  }

  async function tryImageUpload(urls) {
    const fileInput = document.querySelector("input[type='file']");
    if (!fileInput) {
      appendLog("No image file input found.");
      return;
    }

    const files = [];
    for (let i = 0; i < Math.min(urls.length, 20); i += 1) {
      const url = urls[i];
      try {
        const res = await fetch(url, { mode: "cors" });
        if (!res.ok) continue;
        const blob = await res.blob();
        const ext = blob.type.includes("png") ? "png" : "jpg";
        const file = new File([blob], `vehicle_${i + 1}.${ext}`, { type: blob.type || "image/jpeg" });
        files.push(file);
      } catch {
        // Keep going if one image fails due to CORS or network issues.
      }
    }

    if (!files.length) {
      appendLog("Could not convert remote URLs to upload files.");
      return;
    }

    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));

    appendLog(`Attempted image upload with ${files.length} files.`);
  }

  function setNativeValue(el, value) {
    const { set } = Object.getOwnPropertyDescriptor(el.__proto__, "value") || {};
    if (set) {
      set.call(el, String(value));
    } else {
      el.value = String(value);
    }
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function appendLog(message) {
    const stamp = new Date().toLocaleTimeString();
    const line = `[${stamp}] FB: ${message}`;
    const current = await chrome.storage.local.get("logs");
    const logs = [line, ...(current.logs || [])].slice(0, 150);
    await chrome.storage.local.set({ logs, facebookLastRunAt: new Date().toISOString() });
  }
})();
