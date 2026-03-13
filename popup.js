const DEFAULT_SETTINGS = {
  sellerCity: "",
  ctaStyle: "availability",
  includePaymentCTA: false,
  includeTradeCTA: false,
  preferredTone: "friendly",
  titleStyle: "clean"
};

const DEFAULT_DRAFT = {
  title: "",
  price: "",
  mileage: "",
  vin: "",
  make: "",
  model: "",
  trim: "",
  year: "",
  description: "",
  shortDescription: "",
  appointmentDescription: "",
  transmission: "",
  drivetrain: "",
  fuelType: "",
  bodyStyle: "",
  exteriorColor: "",
  images: [],
  sourceUrl: "",
  updatedAt: ""
};

const els = {
  importBtn: document.getElementById("importBtn"),
  importStatus: document.getElementById("importStatus"),
  title: document.getElementById("title"),
  price: document.getElementById("price"),
  mileage: document.getElementById("mileage"),
  description: document.getElementById("description"),
  copyTitleBtn: document.getElementById("copyTitleBtn"),
  copyPriceBtn: document.getElementById("copyPriceBtn"),
  copyDescriptionBtn: document.getElementById("copyDescriptionBtn"),
  copyAllBtn: document.getElementById("copyAllBtn"),
  openFacebookBtn: document.getElementById("openFacebookBtn"),
  refreshImagesBtn: document.getElementById("refreshImagesBtn"),
  photoCount: document.getElementById("photoCount"),
  thumbs: document.getElementById("thumbs"),
  log: document.getElementById("log"),
  sellerCity: document.getElementById("sellerCity"),
  ctaStyle: document.getElementById("ctaStyle"),
  includePaymentCTA: document.getElementById("includePaymentCTA"),
  includeTradeCTA: document.getElementById("includeTradeCTA"),
  preferredTone: document.getElementById("preferredTone"),
  titleStyle: document.getElementById("titleStyle"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn")
};

let currentDraft = { ...DEFAULT_DRAFT };

init();

async function init() {
  const stored = await chrome.storage.local.get(["draft", "settings", "logs"]);
  currentDraft = { ...DEFAULT_DRAFT, ...(stored.draft || {}) };
  const settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };

  bindDraftToUi(currentDraft);
  bindSettingsToUi(settings);
  renderImages(currentDraft.images || []);
  renderLogs(stored.logs || []);

  wireEvents();
}

function wireEvents() {
  els.importBtn.addEventListener("click", importFromCurrentPage);
  els.copyTitleBtn.addEventListener("click", () => copyToClipboard(els.title.value, "Title copied"));
  els.copyPriceBtn.addEventListener("click", () => copyToClipboard(els.price.value, "Price copied"));
  els.copyDescriptionBtn.addEventListener("click", () => copyToClipboard(els.description.value, "Description copied"));
  els.copyAllBtn.addEventListener("click", copyAll);
  els.openFacebookBtn.addEventListener("click", openFacebookCreate);
  els.refreshImagesBtn.addEventListener("click", refreshImages);
  els.saveSettingsBtn.addEventListener("click", saveSettings);

  [els.title, els.price, els.mileage, els.description].forEach((input) => {
    input.addEventListener("input", persistDraftFromUi);
  });
}

async function importFromCurrentPage() {
  setStatus("Importing from current page...");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus("Failed: no active tab");
    return;
  }

  const response = await chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_VEHICLE_PAGE" }).catch(() => null);
  if (!response?.ok) {
    setStatus("Failed: unable to scrape this page");
    appendLog("Scrape failed. Content script not reachable or blocked.");
    return;
  }

  const settings = await getSettings();
  const raw = response.data || {};
  const generated = generateDraft(raw, settings);

  currentDraft = {
    ...DEFAULT_DRAFT,
    ...raw,
    ...generated,
    sourceUrl: tab.url || "",
    updatedAt: new Date().toISOString()
  };

  await chrome.storage.local.set({ draft: currentDraft, lastImportedVehicle: currentDraft });

  bindDraftToUi(currentDraft);
  renderImages(currentDraft.images || []);

  const quality = buildImportQuality(currentDraft);
  setStatus(`Import ${quality}`);
  appendLog(`Scraped title: ${raw.rawTitle || currentDraft.title || "(none)"}`);
  appendLog(`Scraped price: ${raw.price || "(none)"}`);
  appendLog(`Image count: ${(currentDraft.images || []).length}`);
}

function buildImportQuality(draft) {
  let score = 0;
  if (draft.title) score += 1;
  if (draft.price) score += 1;
  if (draft.mileage) score += 1;
  if ((draft.images || []).length > 0) score += 1;

  if (score >= 4) return "success";
  if (score >= 2) return "partial scrape";
  return "failed";
}

function generateDraft(raw, settings) {
  const parsedTitle = parseVehicleTitle(raw.rawTitle || raw.title || "");
  const year = raw.year || parsedTitle.year || "";
  const make = raw.make || parsedTitle.make || "";
  const model = raw.model || parsedTitle.model || "";
  const trim = raw.trim || parsedTitle.trim || "";

  const mileage = normalizeNumber(raw.mileage);
  const price = normalizeNumber(raw.price);

  const generatedTitle = buildMarketplaceTitle({ year, make, model, trim, mileage }, settings);
  const generatedDescriptions = buildDescriptions(
    {
      year,
      make,
      model,
      trim,
      mileage,
      transmission: raw.transmission,
      drivetrain: raw.drivetrain,
      fuelType: raw.fuelType,
      bodyStyle: raw.bodyStyle,
      exteriorColor: raw.exteriorColor,
      dealerComments: raw.dealerComments
    },
    settings
  );

  return {
    title: generatedTitle,
    price,
    mileage,
    year,
    make,
    model,
    trim,
    description: generatedDescriptions.main,
    shortDescription: generatedDescriptions.short,
    appointmentDescription: generatedDescriptions.appointment,
    images: (raw.images || []).slice(0, 30)
  };
}

function buildMarketplaceTitle(vehicle, settings) {
  const base = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ").trim();
  if (!base) return "Vehicle for Sale";

  if (settings.titleStyle === "low-miles" && vehicle.mileage && Number(vehicle.mileage) < 90000) {
    return `${base} Low Miles`;
  }

  if (settings.titleStyle === "clean-car") {
    return `${base} Clean Car`;
  }

  return base;
}

function buildDescriptions(vehicle, settings) {
  const titleLine = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ") || "This vehicle";
  const mileageText = vehicle.mileage ? ` with ${Number(vehicle.mileage).toLocaleString()} miles` : "";

  const features = [];
  if (vehicle.transmission) features.push(vehicle.transmission + " transmission");
  if (vehicle.drivetrain) features.push(vehicle.drivetrain + " drivetrain");
  if (vehicle.fuelType) features.push(vehicle.fuelType + " engine");
  if (vehicle.bodyStyle) features.push(vehicle.bodyStyle + " body style");
  if (vehicle.exteriorColor) features.push(vehicle.exteriorColor + " exterior");

  const fallbackFeatures = ["backup camera", "Bluetooth", "great daily-driver comfort", "clean interior", "smooth ride"];
  const chosen = (features.length ? features : fallbackFeatures).slice(0, 5);

  const toneLine = settings.preferredTone === "professional"
    ? "Well-kept vehicle that is easy to own and enjoyable to drive."
    : settings.preferredTone === "casual"
      ? "Solid ride that looks good and feels good on the road."
      : "Clean, comfortable vehicle that is ready for daily driving.";

  let cta = "If you want to check availability or set up a time to see it, send me a message.";
  if (settings.ctaStyle === "appointment") {
    cta = "Message me and I can help you set a time to come see and test-drive it.";
  } else if (settings.ctaStyle === "details") {
    cta = "Send me a message and I can share more details, walkaround info, and availability.";
  }

  const optionalLines = [];
  if (settings.includePaymentCTA) optionalLines.push("Financing/payment options may be available depending on your situation.");
  if (settings.includeTradeCTA) optionalLines.push("Trade-in questions are welcome.");
  if (settings.sellerCity) optionalLines.push(`Located in ${settings.sellerCity}.`);

  const main = [
    `${titleLine}${mileageText}.`,
    `Nice vehicle with ${chosen.join(", ")}.`,
    toneLine,
    cta,
    ...optionalLines
  ].join("\n\n");

  const short = `${titleLine}${mileageText}. ${chosen.slice(0, 3).join(", ")}. Message me for availability.`;
  const appointment = `${titleLine}${mileageText}. ${toneLine} Message me to check availability and lock in a time to see it.`;

  return { main, short, appointment };
}

function parseVehicleTitle(text) {
  if (!text) return {};
  const clean = text.trim().replace(/\s+/g, " ");
  const yearMatch = clean.match(/\b(19\d{2}|20\d{2})\b/);
  if (!yearMatch) return {};

  const year = yearMatch[1];
  const tail = clean.slice(clean.indexOf(year) + year.length).trim();
  const parts = tail.split(" ");

  return {
    year,
    make: parts[0] || "",
    model: parts[1] || "",
    trim: parts.slice(2, 5).join(" ")
  };
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return "";
  const digits = String(value).replace(/[^\d]/g, "");
  return digits || "";
}

function bindDraftToUi(draft) {
  els.title.value = draft.title || "";
  els.price.value = draft.price || "";
  els.mileage.value = draft.mileage || "";
  els.description.value = draft.description || "";
}

function bindSettingsToUi(settings) {
  els.sellerCity.value = settings.sellerCity;
  els.ctaStyle.value = settings.ctaStyle;
  els.includePaymentCTA.checked = settings.includePaymentCTA;
  els.includeTradeCTA.checked = settings.includeTradeCTA;
  els.preferredTone.value = settings.preferredTone;
  els.titleStyle.value = settings.titleStyle;
}

async function saveSettings() {
  const settings = {
    sellerCity: els.sellerCity.value.trim(),
    ctaStyle: els.ctaStyle.value,
    includePaymentCTA: els.includePaymentCTA.checked,
    includeTradeCTA: els.includeTradeCTA.checked,
    preferredTone: els.preferredTone.value,
    titleStyle: els.titleStyle.value
  };

  await chrome.storage.local.set({ settings });
  appendLog("Settings saved.");
}

function renderImages(images) {
  els.photoCount.textContent = `Photo count: ${images.length}`;
  els.thumbs.innerHTML = "";

  images.slice(0, 8).forEach((url) => {
    const img = document.createElement("img");
    img.src = url;
    img.alt = "vehicle image";
    els.thumbs.appendChild(img);
  });
}

async function refreshImages() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  const response = await chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_IMAGES_ONLY" }).catch(() => null);
  if (!response?.ok) {
    appendLog("Could not refresh images from this page.");
    return;
  }

  currentDraft.images = response.images || [];
  currentDraft.updatedAt = new Date().toISOString();
  await chrome.storage.local.set({ draft: currentDraft });
  renderImages(currentDraft.images);
  appendLog(`Images refreshed: ${currentDraft.images.length}`);
}

async function persistDraftFromUi() {
  currentDraft.title = els.title.value.trim();
  currentDraft.price = normalizeNumber(els.price.value);
  currentDraft.mileage = normalizeNumber(els.mileage.value);
  currentDraft.description = els.description.value.trim();
  currentDraft.updatedAt = new Date().toISOString();

  await chrome.storage.local.set({ draft: currentDraft });
}

async function openFacebookCreate() {
  await persistDraftFromUi();
  await chrome.tabs.create({ url: "https://www.facebook.com/marketplace/create/vehicle" });
  appendLog("Opened Facebook Marketplace vehicle create page.");
}

async function copyAll() {
  const text = [
    `Title: ${els.title.value}`,
    `Price: ${els.price.value}`,
    `Mileage: ${els.mileage.value}`,
    "",
    els.description.value
  ].join("\n");

  await copyToClipboard(text, "All fields copied");
}

async function copyToClipboard(value, successText) {
  try {
    await navigator.clipboard.writeText(value || "");
    appendLog(successText);
  } catch {
    appendLog("Clipboard failed");
  }
}

function setStatus(text) {
  els.importStatus.textContent = `Status: ${text}`;
}

async function appendLog(line) {
  const stamp = new Date().toLocaleTimeString();
  const entry = `[${stamp}] ${line}`;

  const current = await chrome.storage.local.get("logs");
  const logs = [entry, ...(current.logs || [])].slice(0, 100);
  await chrome.storage.local.set({ logs });
  renderLogs(logs);
}

function renderLogs(logs) {
  els.log.textContent = logs.slice(0, 20).join("\n") || "No activity yet.";
}

async function getSettings() {
  const stored = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
}
