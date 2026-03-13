(function () {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "SCRAPE_VEHICLE_PAGE") {
      try {
        const data = scrapeVehiclePage();
        sendResponse({ ok: true, data });
      } catch (error) {
        sendResponse({ ok: false, error: String(error) });
      }
      return true;
    }

    if (message?.type === "SCRAPE_IMAGES_ONLY") {
      try {
        const images = scrapeImages();
        sendResponse({ ok: true, images });
      } catch (error) {
        sendResponse({ ok: false, error: String(error) });
      }
      return true;
    }

    return false;
  });

  function scrapeVehiclePage() {
    const jsonLd = parseJsonLd();
    const meta = parseMeta();
    const dom = parseDom();

    const rawTitle =
      jsonLd.title ||
      jsonLd.name ||
      meta.ogTitle ||
      meta.title ||
      dom.h1 ||
      document.title ||
      "";

    const combinedText = document.body?.innerText || "";

    return {
      rawTitle,
      title: rawTitle,
      year: extractYear(rawTitle) || extractYear(combinedText),
      make: jsonLd.brand || extractFieldFromTitle(rawTitle, 1),
      model: extractFieldFromTitle(rawTitle, 2),
      trim: extractTrim(rawTitle),
      price: jsonLd.price || meta.productPrice || dom.price || findPrice(combinedText),
      mileage: dom.mileage || findMileage(combinedText),
      vin: findVin(combinedText),
      exteriorColor: findByLabel(combinedText, ["Exterior Color", "Color"]),
      transmission: findByLabel(combinedText, ["Transmission"]),
      drivetrain: findByLabel(combinedText, ["Drivetrain", "Drive Type"]),
      fuelType: findByLabel(combinedText, ["Fuel", "Fuel Type"]),
      bodyStyle: findByLabel(combinedText, ["Body Style", "Style"]),
      dealerComments: dom.description || jsonLd.description || meta.description || "",
      images: scrapeImages()
    };
  }

  function parseJsonLd() {
    const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
    const result = {};

    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || "{}");
        const nodes = Array.isArray(parsed) ? parsed : [parsed, ...(parsed['@graph'] || [])];

        nodes.forEach((node) => {
          if (!node || typeof node !== "object") return;
          if (node.name && !result.name) result.name = node.name;
          if (node.description && !result.description) result.description = node.description;
          if (node.brand && !result.brand) result.brand = typeof node.brand === "string" ? node.brand : node.brand.name;
          if (node.image && !result.image) result.image = Array.isArray(node.image) ? node.image[0] : node.image;
          if (node.offers?.price && !result.price) result.price = String(node.offers.price);
          if (node.vehicleModelDate && !result.year) result.year = String(node.vehicleModelDate);
          if (node.model && !result.model) result.model = node.model;
          if (node.name && /\b(19\d{2}|20\d{2})\b/.test(node.name) && !result.title) result.title = node.name;
        });
      } catch {
        // Ignore invalid JSON-LD blocks.
      }
    }

    return result;
  }

  function parseMeta() {
    const read = (selector) => document.querySelector(selector)?.getAttribute("content") || "";
    return {
      ogTitle: read('meta[property="og:title"]'),
      description: read('meta[name="description"]'),
      ogImage: read('meta[property="og:image"]'),
      productPrice: read('meta[property="product:price:amount"]'),
      title: document.title || ""
    };
  }

  function parseDom() {
    const h1 = document.querySelector("h1")?.textContent?.trim() || "";

    const priceNode = queryByClassContains(["price", "payment", "sale"], /^[^\n]{0,40}\$\s?[\d,]+/i);
    const mileageNode = queryByClassContains(["mile", "odometer"], /\d[\d,\.\s]*(mi|miles)\b/i);
    const descNode =
      document.querySelector('[class*="description" i]') ||
      document.querySelector('[id*="description" i]') ||
      document.querySelector('[data-testid*="description" i]');

    return {
      h1,
      price: priceNode ? priceNode.textContent : "",
      mileage: mileageNode ? mileageNode.textContent : "",
      description: descNode?.textContent?.trim() || ""
    };
  }

  function queryByClassContains(tokens, regex) {
    for (const token of tokens) {
      const node = document.querySelector(`[class*="${token}" i]`);
      if (node && regex.test(node.textContent || "")) {
        return node;
      }
    }
    return null;
  }

  function findPrice(text) {
    const match = text.match(/\$\s?([\d,]{3,})/);
    return match ? match[1] : "";
  }

  function findMileage(text) {
    const match = text.match(/([\d,]{2,7})\s*(mi|miles)\b/i);
    return match ? match[1] : "";
  }

  function findVin(text) {
    const match = text.match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
    return match ? match[1] : "";
  }

  function findByLabel(text, labels) {
    for (const label of labels) {
      const regex = new RegExp(`${label}\\s*[:\\-]?\\s*([^\\n\\r]{2,40})`, "i");
      const match = text.match(regex);
      if (match) return match[1].trim();
    }
    return "";
  }

  function extractYear(text) {
    const match = text.match(/\b(19\d{2}|20\d{2})\b/);
    return match ? match[1] : "";
  }

  function extractFieldFromTitle(title, index) {
    const yearMatch = title.match(/\b(19\d{2}|20\d{2})\b/);
    if (!yearMatch) return "";

    const afterYear = title.slice(title.indexOf(yearMatch[1]) + 4).trim();
    const words = afterYear.split(/\s+/);
    return words[index - 1] || "";
  }

  function extractTrim(title) {
    const yearMatch = title.match(/\b(19\d{2}|20\d{2})\b/);
    if (!yearMatch) return "";

    const afterYear = title.slice(title.indexOf(yearMatch[1]) + 4).trim();
    const words = afterYear.split(/\s+/);
    return words.slice(2, 6).join(" ");
  }

  function scrapeImages() {
    const candidates = new Set();

    const addUrl = (url) => {
      if (!url || typeof url !== "string") return;
      const clean = normalizeImageUrl(url);
      if (!clean) return;
      if (!/^https?:\/\//i.test(clean)) return;
      candidates.add(clean);
    };

    const ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute("content");
    addUrl(ogImage);

    [...document.images].forEach((img) => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const src = img.currentSrc || img.src;

      if (!src) return;
      if (w < 300 || h < 200) return;
      if (/logo|icon|sprite|avatar|favicon/i.test(src)) return;
      addUrl(src);
    });

    [...document.querySelectorAll('[style*="background-image"]')].forEach((el) => {
      const style = getComputedStyle(el).backgroundImage;
      const match = style.match(/url\(["']?(.*?)["']?\)/i);
      if (match?.[1]) addUrl(match[1]);
    });

    return [...candidates].slice(0, 50);
  }

  function normalizeImageUrl(url) {
    let next = url.trim();
    if (!next) return "";
    next = next.replace(/\?.*$/, "");
    next = next.replace(/\/\d+x\d+\//i, "/");
    return next;
  }
})();
