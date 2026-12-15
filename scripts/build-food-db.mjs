#!/usr/bin/env node
/**
 * Build assets/data/foods.json from USDA FoodData Central API.
 *
 * Requires FDC_API_KEY in .env (see .env.example) or the environment.
 *
 * Usage:
 *   node scripts/build-food-db.mjs                  # Foundation + SR Legacy (default)
 *   node scripts/build-food-db.mjs --survey          # also FNDDS
 *   node scripts/build-food-db.mjs --branded --max=N # branded (labelNutrients)
 *   node scripts/build-food-db.mjs --survey-file=PATH
 *   node scripts/build-food-db.mjs --portions-file=A.json --portions-file=B.json
 *       adds household portions ("1 large", "1 cup") from USDA bulk downloads
 *       (SR Legacy, Foundation, FNDDS JSON) to foods.json, matched by fdcId.
 *       adds FNDDS survey foods from USDA's bulk download (no API key) to the
 *       existing foods.json: FoodData_Central_survey_food_json_<date>.zip from
 *       https://fdc.nal.usda.gov/download-datasets, unzipped.
 *   node scripts/build-food-db.mjs --cnf-dir=PATH
 *       adds Health Canada's Canadian Nutrient File (2026 CSV edition, unzipped)
 *       as source "cnf". Foods that are unchanged copies of USDA records
 *       (Food_Source_Code 0) are skipped: they are already here as SR Legacy.
 *       Open Government Licence – Canada; the About screen carries the credit.
 *   node scripts/build-food-db.mjs --debug
 *
 * Important USDA constraints handled here:
 * - Do NOT request >25 nutrient IDs in a filter (API rejects). We fetch without
 *   nutrient filters and map ~31 nutrients client-side.
 * - Branded: prefer labelNutrients (per serving); set nutrition_basis accordingly.
 * - Energy IDs: 1008, 2047, 2048 (kcal); 1062 (kJ → kcal).
 * - Batches of 12 with retry backoff 3/6/9/12/15s on 504 / timeouts.
 * - Skip foods with no usable energy; report skip counts.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
loadDotenv({ path: join(ROOT, ".env") });

const OUT_JSON = join(ROOT, "assets/data/foods.json");
const API_BASE = "https://api.nal.usda.gov/fdc/v1";
const BATCH_SIZE = 12;
const PAGE_SIZE = 200;
const BACKOFF_S = [3, 6, 9, 12, 15];

const args = process.argv.slice(2);
const includeSurvey = args.includes("--survey");
const includeBranded = args.includes("--branded");
const debug = args.includes("--debug");
const maxArg = args.find((a) => a.startsWith("--max="));
const surveyFileArg = args.find((a) => a.startsWith("--survey-file="));
const portionFiles = args.filter((a) => a.startsWith("--portions-file=")).map((a) => a.split("=").slice(1).join("="));
const cnfDirArg = args.find((a) => a.startsWith("--cnf-dir="));
const maxFoods = maxArg ? Number(maxArg.split("=")[1]) : Infinity;

/** nutrientId → our key. Mapped client-side; never sent as >25 filter IDs. */
const NUTRIENT_ID_MAP = {
  1008: "calories", // Energy (kcal)
  2047: "calories", // Energy Atwater General
  2048: "calories", // Energy Atwater Specific
  // 1062 handled specially (kJ)
  1003: "protein",
  1004: "fat",
  1005: "carb",
  1079: "fiber",
  2000: "sugars",
  1235: "sugars", // Sugars, total (legacy)
  1258: "saturated_fat",
  1257: "trans_fat",
  1253: "cholesterol",
  1093: "sodium",
  1092: "potassium",
  1087: "calcium",
  1089: "iron",
  1090: "magnesium",
  1091: "phosphorus",
  1095: "zinc",
  1098: "copper",
  1101: "manganese",
  1103: "selenium",
  1162: "vitamin_c",
  1165: "thiamin",
  1166: "riboflavin",
  1167: "niacin",
  1170: "pantothenic_acid",
  1175: "vitamin_b6",
  1177: "folate",
  1186: "folate", // Folate, DFE
  1178: "vitamin_b12",
  1106: "vitamin_a", // Vitamin A, RAE
  1114: "vitamin_d",
  1110: "vitamin_d", // Vitamin D (IU) — only if no 1114
  1109: "vitamin_e",
  1185: "vitamin_k",
};

const LABEL_NUTRIENT_MAP = {
  calories: "calories",
  protein: "protein",
  fat: "fat",
  carbohydrates: "carb",
  fiber: "fiber",
  sugars: "sugars",
  saturatedFat: "saturated_fat",
  transFat: "trans_fat",
  cholesterol: "cholesterol",
  sodium: "sodium",
  potassium: "potassium",
  calcium: "calcium",
  iron: "iron",
};

const NUTRIENT_KEYS = [
  "calories",
  "protein",
  "fat",
  "carb",
  "fiber",
  "sugars",
  "saturated_fat",
  "trans_fat",
  "cholesterol",
  "sodium",
  "potassium",
  "calcium",
  "iron",
  "magnesium",
  "phosphorus",
  "zinc",
  "copper",
  "manganese",
  "selenium",
  "vitamin_c",
  "thiamin",
  "riboflavin",
  "niacin",
  "pantothenic_acid",
  "vitamin_b6",
  "folate",
  "vitamin_b12",
  "vitamin_a",
  "vitamin_d",
  "vitamin_e",
  "vitamin_k",
];

const DATA_TYPE_SOURCE = {
  Foundation: "foundation",
  "SR Legacy": "sr_legacy",
  "Survey (FNDDS)": "survey",
  Branded: "branded",
};

function emptyNutrients() {
  const n = {};
  for (const k of NUTRIENT_KEYS) n[k] = null;
  return n;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function log(...parts) {
  console.log(...parts);
}

function debugLog(...parts) {
  if (debug) console.log("[debug]", ...parts);
}

async function fetchWithRetry(url, options = {}, label = "request") {
  let lastErr;
  for (let attempt = 0; attempt <= BACKOFF_S.length; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60_000);
      let res;
      try {
        res = await fetch(url, { ...options, signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }

      if (res.status === 504 || res.status === 502 || res.status === 503) {
        throw Object.assign(new Error(`HTTP ${res.status}`), {
          retryable: true,
          status: res.status,
        });
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const err = new Error(`HTTP ${res.status} ${label}: ${body.slice(0, 200)}`);
        err.status = res.status;
        err.retryable = res.status === 429;
        throw err;
      }
      return res;
    } catch (err) {
      lastErr = err;
      const retryable =
        err.retryable ||
        err.name === "AbortError" ||
        /timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(String(err.message));
      if (!retryable || attempt === BACKOFF_S.length) throw err;
      const wait = BACKOFF_S[attempt];
      console.warn(
        `  retry ${label} after ${err.message || err} → wait ${wait}s (attempt ${attempt + 1})`
      );
      await sleep(wait * 1000);
    }
  }
  throw lastErr;
}

function mapFoodNutrients(foodNutrients = []) {
  const nutrients = emptyNutrients();
  let kj = null;
  // Prefer primary kcal IDs; fill others only if null
  const priority = { 1008: 3, 2048: 2, 2047: 1 };
  let calPriority = -1;

  for (const fn of foodNutrients) {
    const id = fn.nutrientId ?? fn.nutrient?.id;
    const amount =
      fn.amount ?? fn.value ?? fn.nutrientNumber ?? null;
    if (id == null || amount == null || Number.isNaN(Number(amount))) continue;
    const num = Number(amount);

    if (id === 1062) {
      kj = num;
      continue;
    }
    const key = NUTRIENT_ID_MAP[id];
    if (!key) continue;

    if (key === "calories") {
      const p = priority[id] ?? 0;
      if (p >= calPriority) {
        nutrients.calories = num;
        calPriority = p;
      }
      continue;
    }
    // Prefer first non-null; for folate prefer 1177 then 1186 already ordered by encounter
    if (nutrients[key] == null) nutrients[key] = num;
  }

  if (nutrients.calories == null && kj != null) {
    nutrients.calories = Math.round((kj / 4.184) * 100) / 100;
  }
  return nutrients;
}

function mapLabelNutrients(labelNutrients = {}) {
  const nutrients = emptyNutrients();
  for (const [lk, ourKey] of Object.entries(LABEL_NUTRIENT_MAP)) {
    const entry = labelNutrients[lk];
    if (entry == null) continue;
    const val = typeof entry === "object" ? entry.value : entry;
    if (val == null || Number.isNaN(Number(val))) continue;
    nutrients[ourKey] = Number(val);
  }
  return nutrients;
}

function pickServing(food) {
  // Prefer household serving; fall back to 100g for per_100g foods
  const ss = food.servingSize;
  const su = food.servingSizeUnit;
  if (ss != null && su) return { serving_size: Number(ss), serving_unit: String(su) };

  const portions = food.foodPortions || [];
  if (portions.length) {
    // A real household portion ("1 large") beats FNDDS's "Quantity not
    // specified", which is a statistical average, not something you eat.
    const p =
      portions.find((x) => x.gramWeight > 0 && !/not specified/i.test(x.portionDescription ?? "")) ||
      portions.find((x) => x.gramWeight) ||
      portions[0];
    if (p.gramWeight != null) {
      return {
        serving_size: Number(p.gramWeight),
        serving_unit: "g",
      };
    }
  }
  return { serving_size: 100, serving_unit: "g" };
}

function normalizeFood(food) {
  const dataType = food.dataType;
  const source = DATA_TYPE_SOURCE[dataType] || String(dataType || "unknown").toLowerCase();
  const isBranded = source === "branded";

  let nutrients;
  let nutrition_basis;

  if (isBranded && food.labelNutrients && Object.keys(food.labelNutrients).length) {
    nutrients = mapLabelNutrients(food.labelNutrients);
    nutrition_basis = "per_serving";
  } else {
    nutrients = mapFoodNutrients(food.foodNutrients || []);
    nutrition_basis = "per_100g";
  }

  const { serving_size, serving_unit } = isBranded
    ? {
        serving_size: food.servingSize != null ? Number(food.servingSize) : null,
        serving_unit: food.servingSizeUnit ?? null,
      }
    : pickServing(food);

  const gtin =
    food.gtinUpc || food.gtin || food.barcode || null;

  return {
    id: food.fdcId,
    source_id: food.fdcId,
    name: food.description || food.lowercaseDescription || null,
    description: food.description || null,
    source,
    barcode: gtin,
    gtin,
    brand: food.brandOwner || food.brandName || null,
    serving_size,
    serving_unit,
    nutrition_basis,
    nutrients,
  };
}

async function listFdcIds(apiKey, dataType, limit = Infinity) {
  const ids = [];
  let pageNumber = 1;
  for (;;) {
    if (ids.length >= limit) break;
    const url = new URL(`${API_BASE}/foods/list`);
    url.searchParams.set("api_key", apiKey);
    const body = {
      dataType: [dataType],
      pageSize: PAGE_SIZE,
      pageNumber,
      // CRITICAL: do not pass nutrients array (>25 IDs rejected). Omit entirely.
    };
    debugLog(`list ${dataType} page ${pageNumber}`);
    const res = await fetchWithRetry(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      `list ${dataType} p${pageNumber}`
    );
    const page = await res.json();
    const foods = Array.isArray(page) ? page : page.foods || [];
    if (!foods.length) break;
    for (const f of foods) {
      if (f.fdcId != null) ids.push(f.fdcId);
      if (ids.length >= limit) break;
    }
    log(`  listed ${dataType}: ${ids.length} ids (page ${pageNumber})`);
    if (foods.length < PAGE_SIZE) break;
    pageNumber++;
  }
  return ids.slice(0, Number.isFinite(limit) ? limit : undefined);
}

async function fetchFoodsByIds(apiKey, ids) {
  const url = new URL(`${API_BASE}/foods`);
  url.searchParams.set("api_key", apiKey);
  // No nutrient filter — full nutrients come back; we map client-side.
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fdcIds: ids }),
    },
    `foods batch(${ids.length})`
  );
  return res.json();
}

/**
 * Adds survey (FNDDS) foods from the bulk download to the foods.json already
 * on disk. Same normalising as the API path; existing entries are kept, and a
 * survey food already present by id is not added twice.
 */
async function addSurveyFile(path) {
  const existing = JSON.parse(await readFile(OUT_JSON, "utf8"));
  const bulk = JSON.parse(await readFile(path, "utf8"));
  const list = bulk.SurveyFoods ?? bulk.FoodData ?? [];
  const have = new Set(existing.map((f) => String(f.id)));
  let added = 0;
  let noEnergy = 0;
  for (const raw of list) {
    const norm = normalizeFood({ ...raw, dataType: "Survey (FNDDS)" });
    if (have.has(String(norm.id))) continue;
    if (norm.nutrients.calories == null) {
      noEnergy++;
      continue;
    }
    have.add(String(norm.id));
    existing.push(norm);
    added++;
  }
  const json = JSON.stringify(existing, null, 2) + "\n";
  await writeFile(OUT_JSON, json, "utf8");
  log(`Survey foods added: ${added} (skipped ${noEnergy} with no energy). Total: ${existing.length}`);
  log(`  file size: ${(Buffer.byteLength(json) / 1024 / 1024).toFixed(2)} MB`);
  log("  Update db/data-manifest.ts (count, checksum, bytes) and run npm run verify:import.");
}

const fmtAmount = (n) => {
  if (n == null || !Number.isFinite(Number(n))) return "";
  const v = Number(n);
  const frac = { 0.25: "¼", 0.5: "½", 0.75: "¾", 0.33: "⅓", 0.67: "⅔" }[Math.round(v * 100) / 100];
  if (frac && v < 1) return frac;
  return String(Math.round(v * 100) / 100);
};

/**
 * One portion's label, the way each USDA dataset words it: FNDDS has a whole
 * description ("1 egg"); SR Legacy an amount and a modifier ("1" "large");
 * Foundation an amount and a unit ("1" "oz"). RACC is a regulatory reference
 * amount, shown as a serving. Null when it says nothing a person would pick.
 */
export function portionLabel(p) {
  const desc = (p.portionDescription ?? "").trim();
  // Survey-method bookkeeping, not amounts anyone picks.
  if (/not specified|guideline amount|school|per \d+ ?(lb|oz)/i.test(desc)) return null;
  if (/^1 NLEA serving$/i.test(desc)) return "1 serving";
  if (desc) return desc;
  const unit = p.measureUnit?.name && !/undetermined/i.test(p.measureUnit.name) ? p.measureUnit.name : "";
  const mod = (p.modifier ?? "").trim().replace(/^NLEA serving$/i, "serving");
  if (/^RACC$/i.test(unit)) return "1 serving";
  const words = [mod && !/^\d+$/.test(mod) ? mod : "", unit].filter(Boolean).join(" ").trim();
  if (!words) return null;
  const amt = fmtAmount(p.amount ?? 1);
  return `${amt} ${words}`.trim();
}

async function addPortions(files) {
  const foods = JSON.parse(await readFile(OUT_JSON, "utf8"));
  const byId = new Map();
  for (const path of files) {
    const bulk = JSON.parse(await readFile(path, "utf8"));
    const list = Object.values(bulk)[0] ?? [];
    for (const raw of list) {
      const seen = new Set();
      const out = [];
      for (const p of raw.foodPortions ?? []) {
        const grams = Number(p.gramWeight);
        const label = portionLabel(p);
        if (!label || !(grams > 0) || seen.has(label.toLowerCase())) continue;
        seen.add(label.toLowerCase());
        out.push({ label, grams: Math.round(grams * 10) / 10 });
        if (out.length >= 8) break;
      }
      if (out.length) byId.set(String(raw.fdcId), out);
    }
  }
  let withPortions = 0;
  for (const f of foods) {
    const p = byId.get(String(f.id));
    if (p) {
      f.portions = p;
      withPortions++;
    } else delete f.portions;
  }
  const json = JSON.stringify(foods, null, 2) + "\n";
  await writeFile(OUT_JSON, json, "utf8");
  log(`Portions: ${withPortions} of ${foods.length} foods. File size: ${(Buffer.byteLength(json) / 1024 / 1024).toFixed(2)} MB`);
  log("  Update db/data-manifest.ts (count, checksum, bytes) and run npm run verify:import.");
}

/** CNF nutrient code → our key. Amounts are per 100 g of edible portion. */
export const CNF_NUTRIENT_MAP = {
  208: "calories",
  203: "protein",
  204: "fat",
  205: "carb",
  291: "fiber",
  269: "sugars",
  606: "saturated_fat",
  605: "trans_fat",
  601: "cholesterol",
  307: "sodium",
  306: "potassium",
  301: "calcium",
  303: "iron",
  304: "magnesium",
  305: "phosphorus",
  309: "zinc",
  312: "copper",
  315: "manganese",
  317: "selenium",
  401: "vitamin_c",
  404: "thiamin",
  405: "riboflavin",
  406: "niacin",
  410: "pantothenic_acid",
  415: "vitamin_b6",
  435: "folate",
  418: "vitamin_b12",
  320: "vitamin_a",
  328: "vitamin_d",
  323: "vitamin_e",
  430: "vitamin_k",
};

/** Minimal CSV reader: quoted fields, doubled quotes, BOM. CNF needs no more. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let q = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""])));
}

/**
 * Turn the CNF tables into food records. Pure, so the mapping is tested
 * without the 30 MB download. Measure weights are grams (CNF 2026 publishes
 * the weight itself, not the old ×100 factor); refuse (3) and yield (9) rows
 * are bookkeeping, only user-defined measures (6) are portions.
 */
export function cnfFoods({ names, amounts, measures, conversions }) {
  const nutrientsByFood = new Map();
  for (const a of amounts) {
    const key = CNF_NUTRIENT_MAP[Number(a.Nutrient_Code)];
    if (!key) continue;
    const v = Number(a.Nutrient_Amount);
    if (a.Nutrient_Amount === "" || !Number.isFinite(v)) continue;
    let n = nutrientsByFood.get(a.Food_Code);
    if (!n) nutrientsByFood.set(a.Food_Code, (n = emptyNutrients()));
    n[key] = Math.round(v * 10000) / 10000;
  }
  const measureLabel = new Map(measures.map((m) => [m.Measure_Code, m.Measure_Description_and_Unit_EN.trim()]));
  const portionsByFood = new Map();
  for (const c of conversions) {
    if (c.Measure_Type_Code !== "6") continue;
    const grams = Number(c.Measure_Weight_Conversion);
    const label = measureLabel.get(c.Measure_Code);
    if (!label || !(grams > 0)) continue;
    const list = portionsByFood.get(c.Food_Code) ?? [];
    if (list.length >= 8 || list.some((p) => p.label.toLowerCase() === label.toLowerCase())) continue;
    list.push({ label, grams: Math.round(grams * 10) / 10 });
    portionsByFood.set(c.Food_Code, list);
  }
  const out = [];
  let skippedUsdaCopy = 0;
  let skippedNoEnergy = 0;
  for (const f of names) {
    if (f.Food_Source_Code === "0") { skippedUsdaCopy++; continue; }
    const nutrients = nutrientsByFood.get(f.Food_Code);
    if (!nutrients || nutrients.calories == null) { skippedNoEnergy++; continue; }
    const portions = portionsByFood.get(f.Food_Code);
    const name = f.Food_Description_EN.trim();
    out.push({
      id: `cnf-${f.Food_Code}`,
      source_id: f.Food_Code,
      name,
      description: f.Alternate_Description_EN?.trim() ? `${name} (${f.Alternate_Description_EN.trim()})` : name,
      source: "cnf",
      barcode: null,
      gtin: null,
      brand: null,
      serving_size: portions?.[0]?.grams ?? 100,
      serving_unit: "g",
      nutrition_basis: "per_100g",
      nutrients,
      ...(portions ? { portions } : {}),
    });
  }
  return { foods: out, skippedUsdaCopy, skippedNoEnergy };
}

async function addCnf(dir) {
  const read = async (f) => parseCsv(await readFile(join(dir, f), "utf8"));
  const { foods: cnf, skippedUsdaCopy, skippedNoEnergy } = cnfFoods({
    names: await read("Food_Name.csv"),
    amounts: await read("Nutrient_Amount.csv"),
    measures: await read("Measure_Name.csv"),
    conversions: await read("Measure_Weight_Conversion.csv"),
  });
  const existing = JSON.parse(await readFile(OUT_JSON, "utf8")).filter((f) => f.source !== "cnf");
  const all = existing.concat(cnf);
  const json = JSON.stringify(all, null, 2) + "\n";
  await writeFile(OUT_JSON, json, "utf8");
  log(`CNF foods: ${cnf.length} (skipped ${skippedUsdaCopy} unchanged USDA copies, ${skippedNoEnergy} with no energy). Total: ${all.length}`);
  log(`  file size: ${(Buffer.byteLength(json) / 1024 / 1024).toFixed(2)} MB`);
  log("  Update db/data-manifest.ts (count, checksum, bytes) and run npm run verify:import.");
}

async function main() {
  if (cnfDirArg) return addCnf(cnfDirArg.split("=").slice(1).join("="));
  if (portionFiles.length) return addPortions(portionFiles);
  if (surveyFileArg) return addSurveyFile(surveyFileArg.split("=").slice(1).join("="));
  const apiKey = process.env.FDC_API_KEY?.trim();
  if (!apiKey) {
    console.error(
      "FDC_API_KEY missing. Copy .env.example → .env and set a key from https://fdc.nal.usda.gov/api-key-signup.html"
    );
    console.error("Skipping foods.json generation (no fake USDA data invented).");
    process.exit(2);
  }

  const dataTypes = ["Foundation", "SR Legacy"];
  if (includeSurvey) dataTypes.push("Survey (FNDDS)");
  if (includeBranded) dataTypes.push("Branded");

  log(`Building food DB: ${dataTypes.join(", ")}`);
  if (Number.isFinite(maxFoods)) log(`  --max=${maxFoods}`);

  const allIds = [];
  for (const dt of dataTypes) {
    const remaining = Number.isFinite(maxFoods)
      ? maxFoods - allIds.length
      : Infinity;
    if (remaining <= 0) break;
    const ids = await listFdcIds(apiKey, dt, remaining);
    allIds.push(...ids);
  }

  log(`Total FDC ids to fetch: ${allIds.length}`);

  const foods = [];
  const stats = {
    fetched: 0,
    kept: 0,
    skipped_no_energy: 0,
    skipped_error: 0,
    by_source: {},
  };

  for (let i = 0; i < allIds.length; i += BATCH_SIZE) {
    const batch = allIds.slice(i, i + BATCH_SIZE);
    try {
      const rawList = await fetchFoodsByIds(apiKey, batch);
      const list = Array.isArray(rawList) ? rawList : [];
      stats.fetched += list.length;
      for (const raw of list) {
        try {
          const norm = normalizeFood(raw);
          if (norm.nutrients.calories == null) {
            stats.skipped_no_energy++;
            debugLog(`skip no energy fdcId=${norm.id} ${norm.name}`);
            continue;
          }
          foods.push(norm);
          stats.kept++;
          stats.by_source[norm.source] = (stats.by_source[norm.source] || 0) + 1;
        } catch (e) {
          stats.skipped_error++;
          debugLog(`normalize error: ${e.message}`);
        }
      }
    } catch (e) {
      stats.skipped_error += batch.length;
      console.warn(`  batch failed [${batch.join(",")}]: ${e.message}`);
    }
    if ((i / BATCH_SIZE) % 10 === 0 || i + BATCH_SIZE >= allIds.length) {
      log(
        `  progress ${Math.min(i + BATCH_SIZE, allIds.length)}/${allIds.length} kept=${stats.kept} skipEnergy=${stats.skipped_no_energy}`
      );
    }
  }

  await mkdir(dirname(OUT_JSON), { recursive: true });
  const json = JSON.stringify(foods, null, 2) + "\n";
  await writeFile(OUT_JSON, json, "utf8");
  const bytes = Buffer.byteLength(json, "utf8");

  log("— Food DB summary —");
  log(`  kept:              ${stats.kept}`);
  log(`  fetched:           ${stats.fetched}`);
  log(`  skipped no energy: ${stats.skipped_no_energy}`);
  log(`  skipped errors:    ${stats.skipped_error}`);
  log(`  by source:         ${JSON.stringify(stats.by_source)}`);
  log(`  wrote:             ${OUT_JSON}`);
  log(`  file size:         ${(bytes / 1024 / 1024).toFixed(2)} MB (${bytes} bytes)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
