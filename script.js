"use strict";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_LOCAL_WARNING = "سرویس جست‌وجوی شهر در دسترس نیست. از فهرست محلی شهرها استفاده شد.";
// نام‌های جایگزین در سرویس واقعی جست‌وجو می‌شوند. شناسه برای تشخیص املای درست است.
const CITY_ALIASES = [
  { names: ["ارومیه", "اورمیه", "اورومیه", "urmia", "orumiyeh", "orumieh", "urmiyeh"],
    search: "Orumiyeh", id: 121801, name: "ارومیه",
    admin1: "آذربایجان غربی" },
  { names: ["چابهار", "چاهبهار", "chabahar", "chahbahar", "chabahariran"],
    search: "Chabahar", id: 1161724, name: "چابهار",
    admin1: "سیستان و بلوچستان" },
];
const PLACE_TYPES = {
  PPLC: "پایتخت", PPLA: "مرکز استان", PPLA2: "مرکز شهرستان",
  PPLA3: "مرکز بخش", PPLA4: "مرکز اداری", PPL: "شهر یا آبادی", PPLX: "محدودهٔ شهری",
  PPLL: "آبادی", PPLF: "آبادی", PPLS: "مجموعهٔ آبادی‌ها", PPLR: "آبادی مذهبی",
};
const CACHE_LIFETIME = 30 * 60 * 1000;
const WIND_THEME_SPEED = 30;
const STORAGE_PREFIX = "city-weather:v1:";
const CURRENT_FIELDS = [
  "temperature_2m", "apparent_temperature", "relative_humidity_2m",
  "wind_speed_10m", "weather_code", "is_day",
];
const DAILY_FIELDS = [
  "weather_code", "temperature_2m_max", "temperature_2m_min",
  "precipitation_probability_max",
];

// مرجع مشترک کدهای WMO برای کارت فعلی و تمام کارت‌های روزانه.
const WEATHER_GROUPS = [
  { codes: [0], label: "صاف", icon: "sun", theme: "clear" },
  { codes: [1, 2], label: "کمی ابری", icon: "partly", theme: "partly" },
  { codes: [3], label: "ابری", icon: "cloud", theme: "cloud" },
  { codes: [45, 48], label: "مه", icon: "fog", theme: "fog" },
  { codes: [51, 53, 55, 56, 57], label: "نم‌نم باران", icon: "drizzle", theme: "rain" },
  { codes: [61, 63, 65, 66, 67], label: "باران", icon: "rain", theme: "rain" },
  { codes: [71, 73, 75, 77], label: "برف", icon: "snow", theme: "snow" },
  { codes: [80, 81, 82], label: "رگبار باران", icon: "rain", theme: "rain" },
  { codes: [85, 86], label: "رگبار برف", icon: "snow", theme: "snow" },
  { codes: [95, 96, 99], label: "رعد و برق", icon: "thunder", theme: "thunder" },
];
const UNKNOWN_WEATHER = { label: "نامشخص", icon: "unknown", theme: "unknown" };

// مسیرهای ثابت نمادها. هیچ دادهٔ شبکه در HTML این نمادها وارد نمی‌شود.
const CLOUD = '<path d="M6.4 18.5a3.9 3.9 0 1 1 .8-7.7 5.4 5.4 0 0 1 10.1 1.8h.8a3 3 0 0 1 0 5.9z"/>';
const HIGH_CLOUD = '<path d="M6.4 14.5a3.7 3.7 0 1 1 .8-7.3 5.2 5.2 0 0 1 9.8 1.5h1.1a2.9 2.9 0 0 1 0 5.8z"/>';
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m0-14.2-1.5 1.5M6.4 17.6l-1.5 1.5"/>',
  moon: '<path d="M20.7 14.1A8.6 8.6 0 0 1 9.9 3.3a8.6 8.6 0 1 0 10.8 10.8Z"/>',
  partly: '<path d="M5.2 9a4 4 0 1 1 7.6-2M4 5 2.7 3.7M9 2V.8M2.8 9H1.5"/>' + CLOUD,
  "partly-night": '<path d="M5.6 10.3a5 5 0 0 1 3.7-7.8 5 5 0 0 0 3.5 5.8"/>' + CLOUD,
  cloud: CLOUD,
  fog: HIGH_CLOUD + '<path d="M4 18h16M6 21h12"/>',
  drizzle: HIGH_CLOUD + '<path d="m8 17-1 2m6-2-1 2m6-2-1 2"/>',
  rain: HIGH_CLOUD + '<path d="m8 17-2 4m7-4-2 4m7-4-2 4"/>',
  snow: HIGH_CLOUD + '<path d="M8 18h.01M16 18h.01M12 20.5h.01" stroke-width="2.5"/>',
  thunder: HIGH_CLOUD + '<path d="m13 14-3 4h3l-2 4"/>',
  unknown: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 1 1 4.2 2c-1.3.8-1.7 1.1-1.7 2.5m0 3h.01"/>',
  drop: '<path d="M12 2.5c2.8 4 6 7.1 6 11a6 6 0 0 1-12 0c0-3.9 3.2-7 6-11Z"/>',
  wind: '<path d="M2 8h13a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2.5 2.5 0 1 1-2.5 2.5M5 16h6a2.5 2.5 0 1 1-2.5 2.5"/>',
  thermometer: '<path d="M10 14.2V5a2 2 0 1 1 4 0v9.2a4 4 0 1 1-4 0ZM12 10v7m0 0h.01"/>',
};

const elements = Object.fromEntries([
  "search-form", "city-input", "search-button", "search-message", "forecast-retry", "city-picker",
  "city-results", "results-heading", "recent", "recent-cities", "unit-toggle",
  "weather-view", "current-card", "intro", "current", "city-name", "city-country",
  "current-emblem", "current-temperature", "current-condition", "update-time", "daylight",
  "current-metrics", "source-note", "forecast", "forecast-grid", "city-background", "photo-credit",
].map(id => [id, document.getElementById(id)]));

const numberFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1, useGrouping: false });
const minuteFormat = new Intl.NumberFormat("fa-IR");
const coordinateFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 5, useGrouping: false });
const clockFormat = new Intl.NumberFormat("fa-IR", { minimumIntegerDigits: 2, useGrouping: false });
const weekdayFormat = new Intl.DateTimeFormat("fa-IR", { weekday: "long", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const regionNames = new Intl.DisplayNames("fa-IR", { type: "region", fallback: "none" });

const storedRecent = readStorage("recent", []);
const state = {
  busy: false,
  unit: readStorage("unit", "c") === "f" ? "f" : "c",
  recent: Array.isArray(storedRecent) ? storedRecent.filter(isCity).slice(0, 5) : [],
  weather: null,
  candidates: [],
  searchWarning: "",
  retryCity: null,
};

// اگر مرورگر دسترسی به حافظهٔ محلی نداد، نمایش آنلاین همچنان کار می‌کند.
function readStorage(key, fallback = null) {
  try {
    const value = localStorage.getItem(STORAGE_PREFIX + key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

// دریافت داده یا تغییر واحد با پر شدن حافظهٔ مرورگر متوقف نمی‌شود.
function writeStorage(key, value) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // بدون حافظهٔ محلی، وضعیت جاری تا زمان بستن صفحه در دسترس است.
  }
}

// سرور ممکن است شهرهایی بدون استان یا کشور بازگرداند، اما مختصات ضروری است.
function isCity(city) {
  return typeof city?.name === "string" && city.name.trim() !== "" &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
}

// نام فارسی و لاتین یک شهر، با مختصات یکسان، به کلید یکسان می‌رسند.
function cityKey(city) {
  return city.latitude + "," + city.longitude;
}

// درست بودن ساختار پاسخ را پیش از نمایش یا استفاده از کش بررسی می‌کند.
function isForecast(data) {
  const validTime = typeof data?.current?.time === "string" &&
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(data.current.time) &&
    Number.isFinite(Date.parse(data.current.time + "Z"));
  return validTime && CURRENT_FIELDS.every(field => field in data.current) &&
    Array.isArray(data.daily?.time) && data.daily.time.length >= 7 &&
    data.daily.time.slice(0, 7).every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date))) &&
    DAILY_FIELDS.every(field => Array.isArray(data.daily[field]) && data.daily[field].length >= 7);
}

// کش نامعتبر یا دارای زمان نامعتبر برای نمایش قابل استفاده نیست.
function readForecast(city) {
  const cached = readStorage("forecast:" + cityKey(city));
  if (!Number.isFinite(cached?.receivedAt) || cached.receivedAt <= 0 ||
      cached.receivedAt > Date.now() || !isForecast(cached.data)) return null;
  return cached;
}

// متن‌های دریافتی با textContent قرار می‌گیرند تا به عنوان HTML تفسیر نشوند.
function makeElement(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// نماد انتخاب‌شده از میان مسیرهای ثابت برنامه ساخته می‌شود.
function makeIcon(name) {
  const template = document.createElement("template");
  template.innerHTML = '<svg class="icon icon--' + name +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ICONS[name] + "</svg>";
  return template.content.firstElementChild;
}

// وضعیت‌های خارج از جدول با برچسب «نامشخص» نمایش داده می‌شوند.
function describeWeather(code) {
  return WEATHER_GROUPS.find(group => group.codes.includes(code)) ?? UNKNOWN_WEATHER;
}

// جهت اعداد و نماد یکا را در متن راست‌به‌چپ مستقل نگه می‌دارد.
function isolate(text) {
  const element = makeElement("bdi", "", text);
  element.dir = "ltr";
  return element;
}

// پاسخ API همواره با سلسیوس دریافت می‌شود و تبدیل فقط هنگام نمایش است.
function temperatureNumber(celsius) {
  if (!Number.isFinite(celsius)) return "—";
  const converted = state.unit === "f" ? celsius * 9 / 5 + 32 : celsius;
  return numberFormat.format(converted || 0);
}

// دماهای حسی و روزانه از همان واحد کارت اصلی استفاده می‌کنند.
function temperatureText(celsius) {
  if (!Number.isFinite(celsius)) return "—";
  return temperatureNumber(celsius) + (state.unit === "f" ? "°F" : "°C");
}

// برای مقادیر غایب API به‌جای صفر، خط تیره نشان داده می‌شود.
function measure(value, unit, spaced = false) {
  return Number.isFinite(value) ? numberFormat.format(value) + (spaced ? " " : "") + unit : "—";
}

// تاریخ API یک روز تقویمی به وقت شهر است. UTC از جابه‌جایی آن در مرورگر جلوگیری می‌کند.
function asCalendarDate(isoDate) {
  return new Date(isoDate + "T00:00:00Z");
}

// ساعت پاسخ با timezone=auto از قبل به وقت شهر است و دوباره تبدیل نمی‌شود.
function localClock(isoDateTime) {
  const [hours, minutes] = isoDateTime.slice(11, 16).split(":");
  return clockFormat.format(Number(hours)) + ":" + clockFormat.format(Number(minutes));
}

// بخشی از خود صفحه برای بازخورد جست‌وجو، انتظار و خطا استفاده می‌شود.
function setMessage(text = "", kind = "", retryCity = null) {
  elements["search-message"].dataset.kind = kind;
  elements["search-message"].textContent = text;
  state.retryCity = retryCity;
  elements["forecast-retry"].hidden = !retryCity;
}

// در زمان انتظار، ارسال مجدد فرم و انتخاب دوبارهٔ شهر غیرفعال است.
function setBusy(busy) {
  state.busy = busy;
  elements["search-button"].disabled = busy;
  elements["forecast-retry"].disabled = busy;
  elements["search-button"].textContent = busy ? "در حال دریافت…" : "جست‌وجو";
  elements["weather-view"].setAttribute("aria-busy", String(busy));
  for (const button of document.querySelectorAll(".result-button, .recent-button")) {
    button.disabled = busy;
  }
}

// درخواست‌های کند یا بی‌پاسخ پس از مهلت مشخص به همان مسیر خطای شبکه می‌روند.
async function fetchJSON(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data) || data.error) {
      throw new Error("Invalid API response");
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

// نیم‌فاصله، حرکت‌ها و شکل عربی و فارسی حروف در مقایسهٔ نام یکسان‌اند.
function placeNameKey(name) {
  return String(name ?? "").normalize("NFKD").toLowerCase()
    .replace(/[^\p{L}\p{N}]|\u0640/gu, "")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک");
}

// فقط نتایج معتبر با مختصات قابل ارسال به رابط پیش‌بینی در فهرست قرار می‌گیرند.
async function searchOpenMeteo(query, countryCode = "") {
  const url = new URL(GEOCODING_URL);
  const params = new URLSearchParams({ name: query, count: "5", language: "fa" });
  if (countryCode) params.set("countryCode", countryCode);
  url.search = params;
  const data = await fetchJSON(url);
  if (!("results" in data)) return [];
  if (!Array.isArray(data.results)) throw new Error("Invalid search results");
  return data.results.filter(isCity).slice(0, 5);
}

const iranIndex = new Map();
window.cityWeatherIranPlaces = {};

// فهرست محلی GeoNames فقط در صورت نیاز بارگذاری می‌شود، از جمله در اجرای مستقیم فایل HTML.
function loadIranIndex(bucket) {
  if (!iranIndex.has(bucket)) iranIndex.set(bucket, new Promise(resolve => {
    const script = document.createElement("script");
    script.src = "data/iran/" + bucket + ".js";
    script.onload = () => resolve(window.cityWeatherIranPlaces[bucket]);
    script.onerror = () => {
      iranIndex.delete(bucket);
      resolve(null);
    };
    document.head.append(script);
  }));
  return iranIndex.get(bucket);
}

// جست‌وجوی دقیق نام و نام‌های جایگزین در فهرست سکونتگاه‌های ایران.
async function searchIranIndex(spelling) {
  if (spelling.length < 2) return [];
  const directory = await loadIranIndex(spelling.codePointAt(0) % 24);
  if (!directory) return [];
  return directory.places.filter(place => place[8].includes(spelling))
    .sort((a, b) => b[7] - a[7]).slice(0, 5)
    .map(([id, name, english, province, latitude, longitude, featureCode]) => ({
      id, name, english, latitude, longitude, feature_code: featureCode,
      admin1: directory.provinces[province], country: "ایران", country_code: "IR",
    }));
}

// نام جایگزین نیز به Open-Meteo فرستاده می‌شود و مختصات از نتیجهٔ سرویس می‌آید.
async function searchCities(query) {
  const spelling = placeNameKey(query);
  const alias = CITY_ALIASES.find(place => place.names.includes(spelling));
  const matches = await searchOpenMeteo(query);
  if (!alias || matches.some(city => city.id === alias.id)) return matches;

  const alternatives = await searchOpenMeteo(alias.search, "IR");
  if (!alternatives.some(city => city.id === alias.id)) return matches;
  return alternatives.map(city => city.id === alias.id
    ? { ...city, name: alias.name, admin1: alias.admin1, english: alias.search }
    : city);
}

// مختصات انتخاب‌شده و فیلدهای صورت‌مسئله در یک درخواست ارسال می‌شوند.
async function fetchForecast(city) {
  const url = new URL(FORECAST_URL);
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    current: CURRENT_FIELDS.join(","),
    daily: DAILY_FIELDS.join(","),
    timezone: "auto",
    forecast_days: "7",
  });
  url.search = params.toString().replaceAll("%2C", ",");
  const data = await fetchJSON(url);
  if (!isForecast(data)) throw new Error("Incomplete weather response");
  return data;
}

// کلید این فهرست فقط برای بازیابی نتایج جست‌وجو در زمان قطعی است.
function queryKey(query) {
  return query.toLocaleLowerCase("fa").replace(/[\s\u200c]+/gu, " ");
}

// چند جست‌وجوی اخیر نگه داشته می‌شوند تا قطع سرویس نام‌یابی، انتخاب شهر را مبهم نکند.
function rememberSearch(query, cities) {
  const stored = readStorage("searches", []);
  const previous = Array.isArray(stored) ? stored : [];
  writeStorage("searches", [
    { query, cities },
    ...previous.filter(item => item?.query !== query),
  ].slice(0, 10));
}

// فقط همان جست‌وجوی قبلی با حداقل یک پیش‌بینی ذخیره‌شده دوباره قابل انتخاب است.
function reusableSearch(query) {
  const history = readStorage("searches", []);
  if (!Array.isArray(history)) return [];
  const previous = history.find(item => item?.query === query)?.cities;
  if (!Array.isArray(previous) || !previous.every(isCity) || !previous.some(readForecast)) return [];
  return previous.slice(0, 5);
}

// نام کشور را از کد استاندارد بومی‌سازی می‌کند و در نبود آن از پاسخ سرویس استفاده می‌کند.
function countryName(city) {
  const code = city.country_code;
  if (typeof code === "string" && /^[A-Z]{2}$/.test(code)) {
    const localized = regionNames.of(code);
    if (localized) return localized;
  }
  return city.country || "کشور نامشخص";
}

// اطلاعات استان و کشور حتی وقتی یکی از فیلدها نیامده باشد خوانا می‌ماند.
function cityLocation(city) {
  const labels = [city.admin3, city.admin2, city.admin1 || "استان نامشخص", countryName(city)];
  return labels.filter((label, index) => label &&
    labels.findIndex(value => placeNameKey(value) === placeNameKey(label)) === index).join("، ");
}

// فاصلهٔ مستقیم جغرافیایی برای تمایز گزینه‌ها و اعتبارسنجی موقعیت عکس.
function distanceKm(from, to) {
  const rad = Math.PI / 180;
  const a = Math.sin((to.latitude - from.latitude) * rad / 2) ** 2 +
    Math.cos(from.latitude * rad) * Math.cos(to.latitude * rad) *
    Math.sin((to.longitude - from.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

// جهت و فاصله نسبت به رکورد اصلیِ هم‌نام محاسبه می‌شود، نه مرز رسمی شهر.
function describeRelativeLocation(city, center) {
  if (!center || center === city || distanceKm(center, city) > 60) return "";
  const rad = Math.PI / 180;
  const from = center.latitude * rad;
  const to = city.latitude * rad;
  const delta = (city.longitude - center.longitude) * rad;
  const angle = Math.atan2(Math.sin(delta) * Math.cos(to),
    Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(delta)) / rad;
  const directions = ["شمال", "شمال‌شرق", "شرق", "جنوب‌شرق", "جنوب", "جنوب‌غرب", "غرب", "شمال‌غرب"];
  const direction = directions[(Math.round(angle / 45) + 8) % 8];
  return "حدود " + minuteFormat.format(Math.round(distanceKm(center, city))) + " کیلومتر " + direction + " نقطهٔ اصلی شهر";
}

// پایتخت یا مرکز اداری تنها در گروه گزینه‌های هم‌نام و هم‌استان مبنای مقایسه است.
function cityGroupKey(city) {
  return [city.name, city.admin1, city.country_code || city.country].map(placeNameKey).join("/");
}

const WIKI_IMAGES = { prop: "coordinates|pageimages|pageviews", coprop: "type",
  pvipdays: "30", piprop: "name|thumbnail", pilicense: "free" };
const COMMONS_LICENSES = { iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl" };
const WIKIMEDIA_IMAGE_HOSTS = ["upload.wikimedia.org", "thumb.wikimedia.org"];
const PHOTO_CACHE_AGE = 48 * 60 * 60 * 1000;
const PHOTO_CACHE_SIZE = 24;
const EARTH_TILE = 2048;
const LANDSAT_LAYER = "Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual";
const LANDSAT_DATE = "2000-12-01";
const NASA_BLUE_MARBLE = "https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/";
const LANDMARK_NAME = /tower|palace|castle|citadel|fortress|mosque|cathedral|basilica|temple|bridge|monument|museum|square|skyline|panorama|waterfront|old town|historic|ascensor|aqueduct|برج|کاخ|قلعه|ارگ|مسجد|کلیسا|پل|میدان|موزه|آرامگاه|بافت تاریخی|منظره|panor[aâ]m/i;
const REJECT_PHOTO = /(?:\bmap\b|\bflag\b|logo|monta(?:ge|gem)|collage|coat.of.arms|in.1.frame|painting|battle|siege|derailment|accident|disaster|stamp|پرچم|نقشه|تصادف|نشان رسمی)/i;
let photoRequest;
const savedPhotos = readStorage("city-photos:v1", []);
let photoCache = Array.isArray(savedPhotos) ? savedPhotos : [];

// با تغییر شهر، درخواست و پیش‌بارگیری عکس قبلی لغو می‌شوند.
function clearCityPhoto() {
  photoRequest?.abort();
  document.body.classList.remove("has-city-photo");
  elements["city-background"].hidden = true;
  elements["city-background"].removeAttribute("src");
  elements["photo-credit"].hidden = true;
  delete elements["photo-credit"].dataset.kind;
  elements["photo-credit"].replaceChildren();
}

// تصویر همراه پروژه با شناسهٔ مکان یا نام، کشور و فاصلهٔ نزدیک پیدا می‌شود.
function bundledPhoto(city) {
  const photos = window.cityWeatherPhotos ?? [];
  return photos.find(photo => city.id === photo.id && distanceKm(city, photo) <= 2);
}

// برای آبادی‌ها شعاع کوچک‌تر است تا عکس شهر مجاور جای محل انتخاب‌شده نیفتد.
function cityPhotoRadius(city) {
  if (city.population >= 50000) return 10;
  if (city.population >= 5000) return 6;
  return city.population > 0 ? 2.5 : 6;
}

// API عمومی ویکی‌مدیا با CORS، پاسخ JSON و بدون دسترسی کاربری فراخوانی می‌شود.
async function wikiData(host, params, signal) {
  if (signal.aborted) return [];
  const url = new URL("/w/api.php", "https://" + host);
  url.search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params });
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(5200)]) });
  if (!response.ok) throw new Error("Wikimedia " + response.status);
  const data = await response.json();
  return data.query?.pages ?? [];
}

// عکس و منبع باید از میزبان‌های مشخص ویکی‌مدیا و دارای نشانی HTTPS باشند.
function trustedPhotoUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && hosts.includes(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}

// نشانی و اعتبار عکس بین بازدیدها نگه داشته می‌شود. خود تصویر از کش مرورگر استفاده می‌کند.
function savedCityPhoto(key) {
  const entry = photoCache.find(item => item?.key === key);
  const photo = entry?.photo;
  const age = Date.now() - entry?.storedAt;
  if (!photo || !(age >= 0 && age < PHOTO_CACHE_AGE) ||
      !trustedPhotoUrl(photo.url, WIKIMEDIA_IMAGE_HOSTS) ||
      !trustedPhotoUrl(photo.source, ["commons.wikimedia.org"]) ||
      typeof photo.label !== "string" || typeof photo.author !== "string" ||
      typeof photo.license !== "string") return null;
  return { ...photo, licenseUrl: trustedPhotoUrl(photo.licenseUrl, ["creativecommons.org"]) };
}

// نشانی عکس تأییدشده و اطلاعات منبع را با زمان دریافت در کش نگه می‌دارد.
function rememberCityPhoto(key, photo) {
  const now = Date.now();
  photoCache = [{ key, photo, storedAt: now }, ...photoCache.filter(item =>
    item && item.key !== key && now - item.storedAt < PHOTO_CACHE_AGE)].slice(0, PHOTO_CACHE_SIZE);
  writeStorage("city-photos:v1", photoCache);
}

// اطلاعات عکاس از متادیتا به متن ساده تبدیل می‌شود تا HTML در رابط درج نشود.
function plainMetadata(value) {
  const template = document.createElement("template");
  template.innerHTML = value || "";
  return template.content.textContent.trim().replace(/\s+/g, " ");
}

// عکس باید افقی باشد و نام فایل یا مقاله نشان ندهد که نقشه، کلاژ یا تصویر یک رویداد است.
function suitablePhoto(name, width, height, label = "") {
  const description = (name + " " + label).replaceAll("_", " ");
  return width >= 640 && height > 0 && width / height >= 1.16 &&
    /\.(?:jpe?g|webp)$/i.test(name) && !REJECT_PHOTO.test(description);
}

// فاصلهٔ نزدیک‌ترین مختصات ثبت‌شدهٔ صفحه تا نقطهٔ انتخابی شهر.
function pageDistance(page, city) {
  const coordinates = (page.coordinates ?? []).filter(point => Number.isFinite(point.lat) && Number.isFinite(point.lon));
  return Math.min(...coordinates.map(point => distanceKm(city, { latitude: point.lat, longitude: point.lon })));
}

// فقط فایل‌های آزاد ویکی‌انبار با منبع و نام پدیدآورنده به پس‌زمینه وارد می‌شوند.
function creditedPhoto(file, url, label) {
  const info = file?.imageinfo?.[0];
  if (!info) return null;
  const metadata = info.extmetadata;
  const author = plainMetadata(metadata?.Artist?.value);
  const license = plainMetadata(metadata?.LicenseShortName?.value);
  const licenseUrl = trustedPhotoUrl(metadata?.LicenseUrl?.value, ["creativecommons.org"]);
  const source = trustedPhotoUrl(info.descriptionurl, ["commons.wikimedia.org"]);
  // ترکیب تصویر و فیلتر فقط با مجوزهایی انجام می‌شود که تغییر و بازنشر را اجازه می‌دهند.
  const permitsReuse = /^CC (?:BY(?:-SA)? \d|0\b)/i.test(license) ||
    /^CC0\b|^Public domain\b/i.test(license);
  if (!permitsReuse || !source || (!author && !/public domain|^CC0/i.test(license))) return null;
  const image = trustedPhotoUrl(url, WIKIMEDIA_IMAGE_HOSTS);
  return image ? { url: image, label, author, license, licenseUrl, source } : null;
}

// در نتیجه‌های نزدیک، بازدید مقاله و نوع مکان به تشخیص دیدنی‌های شاخص کمک می‌کند.
function landmarkCandidates(pages, city) {
  const candidates = pages.flatMap(page => {
    const distance = pageDistance(page, city);
    const thumb = page.thumbnail;
    if (distance > cityPhotoRadius(city) || !suitablePhoto(page.pageimage ?? "", thumb?.width, thumb?.height, page.title)) return [];
    const landmark = LANDMARK_NAME.test(page.title + " " + page.pageimage.replaceAll("_", " ")) ||
      page.coordinates?.some(point => point.type === "landmark");
    const views = Object.values(page.pageviews ?? {}).reduce((sum, daily) => sum + (daily || 0), 0);
    if (!landmark && views < 800) return [];
    return [{ page, score: (landmark ? 12 : 0) + Math.log1p(views) * 2 - distance / 4 }];
  });
  return candidates.sort((a, b) => b.score - a.score).map(item => item.page);
}

// مشخصات چند عکس با هم درخواست می‌شود تا اگر مجوز اولی مناسب نبود، گزینهٔ دیگری در دسترس باشد.
async function wikipediaPhotos(pages, city, signal) {
  const unique = new Map();
  for (const page of pages) {
    const thumb = page.thumbnail;
    if (pageDistance(page, city) <= cityPhotoRadius(city) && suitablePhoto(page.pageimage ?? "", thumb?.width, thumb?.height, page.title)) {
      const key = placeNameKey(page.pageimage);
      if (!unique.has(key)) unique.set(key, page);
    }
  }
  const candidates = [...unique.values()].slice(0, 7);
  if (!candidates.length) return [];
  const files = await wikiData("commons.wikimedia.org", {
    titles: candidates.map(page => "File:" + page.pageimage).join("|"),
    prop: "imageinfo", iiprop: "url|extmetadata", ...COMMONS_LICENSES,
  }, signal);
  return candidates.map(page => {
    const file = files.find(item => placeNameKey(item.title?.replace(/^File:/i, "")) === placeNameKey(page.pageimage));
    return creditedPhoto(file, page.thumbnail.source, page.title || city.name);
  }).filter(Boolean);
}

// برای شهرهای بی‌عکس در ویکی‌پدیا، عکس‌های مکان‌دار بناها و منظره‌های نزدیک جست‌وجو می‌شوند.
async function nearbyCommonsPhotos(city, coordinates, width, signal) {
  const radius = Math.min(6, cityPhotoRadius(city));
  const pages = await wikiData("commons.wikimedia.org", {
    generator: "geosearch", ggscoord: coordinates, ggsradius: String(radius * 1000), ggslimit: "28",
    ggsnamespace: "6", ggsprimary: "all", prop: "coordinates|imageinfo", coprimary: "all",
    iiprop: "url|extmetadata|size|mime", iiurlwidth: width, ...COMMONS_LICENSES,
  }, signal);
  return pages.flatMap(file => {
    const info = file.imageinfo?.[0];
    if (!info || pageDistance(file, city) > radius) return [];
    const name = file.title?.replace(/^File:/i, "") ?? "";
    if (!LANDMARK_NAME.test(name) || !suitablePhoto(name, info.thumbwidth ?? info.width, info.thumbheight ?? info.height)) return [];
    const label = name.replace(/\.[^.]+$/, "").replaceAll("_", " ");
    const photo = creditedPhoto(file, info.thumburl ?? info.url, label);
    return photo ? [photo] : [];
  }).slice(0, 4);
}

// هر مسیر به‌محض آماده‌کردن عکس قابل‌نمایش می‌تواند برنده شود.
async function findCityPhoto(city, width, signal) {
  const title = city.english || city.name;
  const language = /\p{Script=Arabic}/u.test(title) ? "fa" : "en";
  const coordinates = city.latitude + "|" + city.longitude;
  const controller = new AbortController();
  const lookup = AbortSignal.any([signal, controller.signal]);
  const parameters = { ...WIKI_IMAGES, pithumbsize: width };
  const exact = wikiData(language + ".wikipedia.org", { titles: title, redirects: "1", ...parameters }, lookup);
  const nearby = wikiData("en.wikipedia.org", { generator: "geosearch", ggscoord: coordinates,
    ggsradius: "10000", ggslimit: "40", ...parameters }, lookup);
  try {
    return await Promise.any([
      exact.then(pages => prepareWikiPhoto(pages, city, lookup)),
      nearby.then(pages => prepareWikiPhoto(landmarkCandidates(pages, city), city, lookup)),
    ]);
  } catch {
    // اگر هر دو مسیر ویکی‌پدیا ناموفق باشند، جست‌وجوی ویکی‌انبار اجرا می‌شود.
  } finally {
    controller.abort();
  }
  if (signal.aborted) return null;
  const photos = await nearbyCommonsPhotos(city, coordinates, width, signal).catch(() => []);
  return firstLoadedPhoto(photos, signal);
}

// در مسابقهٔ مسیرها، نبودن عکس قابل‌نمایش یک نتیجهٔ موفق نیست.
async function prepareWikiPhoto(pages, city, signal) {
  const photos = await wikipediaPhotos(pages, city, signal);
  const result = await firstLoadedPhoto(photos, signal);
  if (!result) throw new Error("No suitable city photo");
  return result;
}

// اولین عکس قابل‌نمایش را از میان سه گزینهٔ برتر پیدا می‌کند.
async function firstLoadedPhoto(photos, signal) {
  for (const photo of photos.slice(0, 3)) {
    if (signal.aborted) break;
    const image = await loadPhotoImage(photo.url, signal);
    if (image && !signal.aborted) return { photo, image };
  }
  return null;
}

// فقط عکسی که مرورگر توانسته باز کند نمایش داده می‌شود و دانلود طولانی قابل لغو است.
async function loadPhotoImage(url, signal, crossOrigin = false) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(4300)]);
  if (deadline.aborted) return null;
  const image = new Image();
  if (crossOrigin) image.crossOrigin = "anonymous";
  const cancel = () => image.removeAttribute("src");
  deadline.addEventListener("abort", cancel, { once: true });
  image.src = url;
  try {
    await image.decode();
    return deadline.aborted ? null : image;
  } catch {
    return null;
  } finally {
    deadline.removeEventListener("abort", cancel);
  }
}

// تصویر آرشیوی Landsat دقیقاً حول همان مختصاتی درخواست می‌شود که برای پیش‌بینی فرستاده شده‌اند.
async function loadSatelliteView(city, width, signal) {
  const lat = city.latitude;
  const lon = city.longitude;
  const halfHeight = .048;
  const halfWidth = .085 / Math.max(.25, Math.cos(lat * Math.PI / 180));
  if (Math.abs(lat) >= 80 || Math.abs(lon) + halfWidth > 180) return null;
  const url = new URL("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi");
  url.search = new URLSearchParams({
    SERVICE: "WMS", REQUEST: "GetMap", VERSION: "1.3.0", LAYERS: LANDSAT_LAYER,
    STYLES: "", CRS: "EPSG:4326",
    BBOX: [lat - halfHeight, lon - halfWidth, lat + halfHeight, lon + halfWidth].map(value => value.toFixed(7)).join(","),
    WIDTH: width === "960" ? "768" : "1024", HEIGHT: width === "960" ? "432" : "576",
    FORMAT: "image/png", TIME: LANDSAT_DATE, TRANSPARENT: "TRUE",
  });
  const image = await loadPhotoImage(url.href, signal, true);
  if (!image || signal.aborted || !hasSatelliteCoverage(image)) return null;
  return { image, photo: { kind: "satellite", label: city.name, author: "NASA GIBS / Landsat WELD",
    source: "https://www.earthdata.nasa.gov/data/tools/gibs" } };
}

// پاسخ تصویری خالی پوشش ماهواره‌ای محسوب نمی‌شود.
function hasSatelliteCoverage(image) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 5;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, 5, 5);
    const pixels = context.getImageData(0, 0, 5, 5).data;
    return pixels[12 * 4 + 3] > 200 && pixels.some((channel, index) => index % 4 !== 3 && channel > 22);
  } catch {
    return false;
  }
}

// مختصات روی تصویر سراسری با طول جغرافیاییِ دورپیچ و عرض محدود به قطب‌ها رسم می‌شوند.
function cityMapFrame(city) {
  const worldWidth = 4 * EARTH_TILE;
  const worldHeight = 2 * EARTH_TILE;
  const centerX = (city.longitude + 180) / 360 * worldWidth;
  const centerY = (90 - city.latitude) / 180 * worldHeight;
  const spanX = worldWidth * .043 / Math.max(.42, Math.cos(city.latitude * Math.PI / 180));
  const spanY = worldHeight * .05;
  const left = centerX - spanX / 2;
  const top = Math.max(0, Math.min(worldHeight - spanY, centerY - spanY / 2));
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  const scaleX = canvas.width / spanX;
  const scaleY = canvas.height / spanY;
  return { canvas, context, left, top, spanX, spanY, scaleX, scaleY,
    pinX: (centerX - left) * scaleX, pinY: (centerY - top) * scaleY };
}

// شبکهٔ مختصات پیش از تکمیل تصویر محلی هم مکان انتخاب‌شده را مشخص می‌کند.
function drawCityGrid(frame) {
  const { canvas, context, pinX, pinY } = frame;
  const gradient = context.createRadialGradient(pinX, pinY, 8, pinX, pinY, 620);
  gradient.addColorStop(0, "#355b64");
  gradient.addColorStop(1, "#142632");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#def2f83b";
  context.beginPath();
  for (let x = pinX % 64; x < canvas.width; x += 64) {
    context.moveTo(x, 0);
    context.lineTo(x, canvas.height);
  }
  for (let y = pinY % 54; y < canvas.height; y += 54) {
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
  }
  context.stroke();
  drawCityPin(frame);
}

// نقطهٔ مختصات شهر را روی نمای جغرافیایی مشخص می‌کند.
function drawCityPin({ context, pinX, pinY }) {
  context.strokeStyle = "#f3eee1a8";
  context.lineWidth = 1.5;
  for (const radius of [10, 21, 37]) {
    context.beginPath();
    context.arc(pinX, pinY, radius, 0, 2 * Math.PI);
    context.stroke();
  }
  context.fillStyle = "#ffe4b2";
  context.beginPath();
  context.arc(pinX, pinY, 4, 0, 2 * Math.PI);
  context.fill();
}

// تکه‌های Blue Marble از فایل‌های پروژه می‌آیند؛ شهرهای مرزی از هر دو سوی خط تاریخ پوشش می‌گیرند.
async function drawRegionalSatellite(frame, signal) {
  const { context, left, top, spanX, spanY, scaleX, scaleY } = frame;
  const pending = [];
  for (let row = Math.floor(top / EARTH_TILE); row * EARTH_TILE < top + spanY; row += 1) {
    for (let column = Math.floor(left / EARTH_TILE); column * EARTH_TILE < left + spanX; column += 1) {
      const wrapped = (column % 4 + 4) % 4;
      const tile = "assets/earth/" + row + "-" + wrapped + ".webp";
      pending.push(loadPhotoImage(tile, signal).then(image => ({ image, row, column })));
    }
  }
  const tiles = await Promise.all(pending);
  if (signal.aborted || tiles.some(tile => !tile.image)) return false;
  for (const { image, row, column } of tiles) {
    context.drawImage(image, (column * EARTH_TILE - left) * scaleX,
      (row * EARTH_TILE - top) * scaleY, EARTH_TILE * scaleX, EARTH_TILE * scaleY);
  }
  drawCityPin(frame);
  return true;
}

// پیوند نقشهٔ همین مختصات در همهٔ نماهای جغرافیایی قابل بررسی است.
function locationMap(city) {
  return "https://www.openstreetmap.org/?mlat=" + city.latitude + "&mlon=" + city.longitude +
    "#map=12/" + city.latitude + "/" + city.longitude;
}

// انتساب عکس در کنار سایر منابع، با نام عکاس و پیوند اثر و مجوز، نشان داده می‌شود.
function renderPhotoCredit(photo, city) {
  const credit = elements["photo-credit"];
  const source = makeElement("a", "", photo.label);
  source.dir = "auto";
  source.href = photo.source;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  const license = photo.licenseUrl ? makeElement("a", "", photo.license) : makeElement("span", "", photo.license);
  license.dir = "ltr";
  if (photo.licenseUrl) {
    license.href = photo.licenseUrl;
    license.target = "_blank";
    license.rel = "noopener noreferrer";
  }
  const prefixes = { aerial: "نمای هوایی ", satellite: "نمای ماهواره‌ای آرشیوی ",
    regional: "نمای ماهواره‌ای منطقهٔ ", map: "مختصات " };
  credit.dataset.kind = photo.kind || "photo";
  credit.replaceChildren(prefixes[photo.kind] ?? "عکس پس‌زمینهٔ ", source);
  if (photo.author) credit.append(" · " + photo.author);
  if (photo.license) credit.append(" · ", license);
  if (photo.kind && photo.kind !== "map") {
    const map = makeElement("a", "", "نقشهٔ موقعیت");
    map.href = locationMap(city);
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    credit.append(" · ", map);
  }
  credit.hidden = false;
}

// پس‌زمینه می‌تواند عکس آماده یا بوم جغرافیایی باشد؛ عنصر آماده مستقیماً وارد صفحه می‌شود.
function presentCityView({ image, photo }, city) {
  const background = elements["city-background"];
  image.id = background.id;
  image.className = background.className;
  if (image instanceof HTMLImageElement) image.alt = "";
  image.setAttribute("aria-hidden", "true");
  background.replaceWith(image);
  elements["city-background"] = image;
  document.body.classList.add("has-city-photo");
  renderPhotoCredit(photo, city);
}

// تغییر پس‌زمینه مستقل از پیش‌بینی است و شکست عکس، جست‌وجو یا نمایش هوا را متوقف نمی‌کند.
async function showCityPhoto(city) {
  clearCityPhoto();
  photoRequest = new AbortController();
  const { signal } = photoRequest;
  const width = window.innerWidth <= 760 ? "960" : "1280";
  const key = (city.id ?? "") + ":" + cityKey(city) + ":" + width;
  const local = bundledPhoto(city);
  const cached = local ?? savedCityPhoto(key);
  let result = cached ? await firstLoadedPhoto([cached], signal) : null;
  if (signal.aborted) return;
  if (result) {
    presentCityView(result, city);
    return;
  }

  const frame = cityMapFrame(city);
  if (frame.context) {
    drawCityGrid(frame);
    presentCityView({ image: frame.canvas, photo: { kind: "map", label: city.name, source: locationMap(city) } }, city);
    void drawRegionalSatellite(frame, signal).then(ready => {
      if (ready && !signal.aborted && elements["city-background"] === frame.canvas) {
        renderPhotoCredit({ kind: "regional", label: city.name, author: "NASA Earth Observatory",
          source: NASA_BLUE_MARBLE }, city);
      }
    }).catch(() => {});
  }

  // اگر عکس محلی سریع آماده نشد، تصویر ماهواره‌ای در مسیر جداگانه شروع می‌شود.
  const satelliteController = new AbortController();
  const satelliteSignal = AbortSignal.any([signal, satelliteController.signal]);
  const satelliteTimer = setTimeout(async () => {
    if (satelliteSignal.aborted) return;
    const satellite = await loadSatelliteView(city, width, satelliteSignal).catch(() => null);
    if (satellite && !satelliteSignal.aborted) presentCityView(satellite, city);
  }, 900);
  result = await findCityPhoto(city, width, signal).catch(() => null);
  if (signal.aborted || result) {
    clearTimeout(satelliteTimer);
    satelliteController.abort();
  }
  if (result && !signal.aborted) {
    rememberCityPhoto(key, result.photo);
    presentCityView(result, city);
  }
}

// فهرست انتخاب شهر با اطلاعات لازم برای تمایز نام‌های مشابه نشان داده می‌شود.
function renderOptions(cities = []) {
  state.candidates = cities;
  const groups = new Map();
  for (const city of cities) {
    const key = cityGroupKey(city);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(city);
  }
  const items = cities.map((city, index) => {
    const item = makeElement("li");
    const button = makeElement("button", "result-button");
    button.type = "button";
    button.value = String(index);
    button.disabled = state.busy;
    const group = groups.get(cityGroupKey(city));
    const center = group.find(place => ["PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4"].includes(place.feature_code));
    const type = PLACE_TYPES[city.feature_code];
    const title = makeElement("span", "result-title");
    title.append(makeElement("strong", "", city.name));
    if (type) title.append(makeElement("span", "result-type", type));
    button.append(title, makeElement("small", "", cityLocation(city)));
    if (group.length > 1) {
      const direction = describeRelativeLocation(city, center);
      if (direction) button.append(makeElement("small", "result-direction", direction));
      const coords = makeElement("small", "result-coordinates");
      coords.append("مختصات ", isolate(coordinateFormat.format(city.latitude) + "، " + coordinateFormat.format(city.longitude)));
      button.append(coords);
    }
    item.append(button);
    return item;
  });
  elements["city-results"].replaceChildren(...items);
  elements["city-picker"].hidden = cities.length === 0;
}

// کلید مختصات مانع از تکرار شهر با نام‌های متفاوت می‌شود.
function rememberCity(city) {
  state.recent = [city, ...state.recent.filter(item => cityKey(item) !== cityKey(city))].slice(0, 5);
  writeStorage("recent", state.recent);
}

// هر دکمه مختصات شهر را از تاریخچه می‌گیرد و به نام‌یابی نیاز ندارد.
function renderRecent() {
  const activeKey = state.weather ? cityKey(state.weather.city) : "";
  const buttons = state.recent.map((city, index) => {
    const item = makeElement("li");
    const button = makeElement("button", "recent-button", city.name);
    button.type = "button";
    button.value = String(index);
    button.disabled = state.busy;
    const identical = state.recent.filter(item => cityGroupKey(item) === cityGroupKey(city));
    const kind = PLACE_TYPES[city.feature_code];
    if (identical.length > 1 && kind) button.append(" · " + kind);
    const detail = identical.length > 1 ?
      "، " + coordinateFormat.format(city.latitude) + " / " + coordinateFormat.format(city.longitude) : "";
    button.title = cityLocation(city) + detail;
    button.setAttribute("aria-label", city.name + "، " + cityLocation(city) + detail);
    if (cityKey(city) === activeKey) button.setAttribute("aria-current", "true");
    item.append(button);
    return item;
  });
  elements["recent-cities"].replaceChildren(...buttons);
  elements.recent.hidden = buttons.length === 0;
}

// مقدار فعال روی دکمه مشخص است و برچسب آن رفتار کلیک بعدی را می‌گوید.
function renderUnit() {
  const isCelsius = state.unit === "c";
  for (const label of elements["unit-toggle"].querySelectorAll("[data-unit]")) {
    label.classList.toggle("is-active", label.dataset.unit === state.unit);
  }
  elements["unit-toggle"].setAttribute("aria-label", isCelsius ?
    "واحد سلسیوس فعال است. تغییر به فارنهایت" : "واحد فارنهایت فعال است. تغییر به سلسیوس");
}

// برچسب، نماد و مقدار هر شاخص را در یک گروه معنایی قرار می‌دهد.
function buildMetric(label, icon, value) {
  const metric = makeElement("div", "metric");
  const title = makeElement("dt");
  const description = makeElement("dd");
  title.append(makeIcon(icon), label);
  description.append(isolate(value));
  metric.append(title, description);
  return metric;
}

// تغییر روز و شب و وضعیت هوا فقط از راه کلاس‌های CSS انجام می‌شود.
function renderCurrent(city, current) {
  const condition = describeWeather(current.weather_code);
  const isNight = current.is_day === 0;
  let icon = condition.icon;
  if (isNight && icon === "sun") icon = "moon";
  if (isNight && icon === "partly") icon = "partly-night";
  const hero = elements["current-card"];
  hero.className = "hero hero--" + condition.theme;
  hero.classList.toggle("hero--night", isNight);
  // در شرایط بادخیز تم تغییر می‌کند و عنوان رسمی وضعیت WMO ثابت می‌ماند.
  const canShowWind = ["clear", "partly", "cloud"].includes(condition.theme);
  hero.classList.toggle("hero--wind", canShowWind && current.wind_speed_10m >= WIND_THEME_SPEED);
  hero.setAttribute("aria-labelledby", "city-name");
  elements.intro.hidden = true;
  elements.current.hidden = false;
  elements["city-name"].textContent = city.name;
  elements["city-country"].textContent = countryName(city);
  const [isoDate] = current.time.split("T");
  const time = isolate(localClock(current.time));
  elements["update-time"].replaceChildren("هوای فعلی • ساعت ", time, " به وقت شهر");
  time.title = dateFormat.format(asCalendarDate(isoDate));
  elements["current-temperature"].replaceChildren(isolate(temperatureNumber(current.temperature_2m)));
  if (Number.isFinite(current.temperature_2m)) {
    elements["current-temperature"].append(makeElement("small", "", state.unit === "f" ? "°F" : "°C"));
  }
  elements["current-emblem"].replaceChildren(makeIcon(icon));
  elements["current-condition"].textContent = condition.label;
  elements.daylight.hidden = current.is_day !== 0 && current.is_day !== 1;
  elements.daylight.replaceChildren(makeIcon(isNight ? "moon" : "sun"), isNight ? "شب" : "روز");
  elements["current-metrics"].replaceChildren(
    buildMetric("دمای احساسی", "thermometer", temperatureText(current.apparent_temperature)),
    buildMetric("رطوبت", "drop", measure(current.relative_humidity_2m, "٪")),
    buildMetric("سرعت باد", "wind", measure(current.wind_speed_10m, "km/h", true)),
  );
}

// چیدمان daily ستونی است. اطلاعات هر کارت از یک اندیس مشترک خوانده می‌شود.
function buildDay(daily, date, index) {
  const item = makeElement("li", "forecast-card");
  item.classList.toggle("forecast-card--today", index === 0);
  const name = makeElement("h3", "", index === 0 ? "امروز" : weekdayFormat.format(asCalendarDate(date)));
  name.title = dateFormat.format(asCalendarDate(date));
  const condition = describeWeather(daily.weather_code[index]);
  const weather = makeElement("p", "daily-condition");
  weather.append(makeIcon(condition.icon), condition.label);
  const range = makeElement("dl", "temp-range");
  for (const [label, value] of [
    ["بیشینه", daily.temperature_2m_max[index]],
    ["کمینه", daily.temperature_2m_min[index]],
  ]) {
    const group = makeElement("div");
    const temperature = makeElement("dd");
    temperature.append(isolate(temperatureText(value)));
    group.append(makeElement("dt", "", label), temperature);
    range.append(group);
  }
  const precipitation = makeElement("p", "daily-precip");
  precipitation.append(makeIcon("drop"), makeElement("span", "sr-only", "احتمال "),
    makeElement("span", "", "بارش"),
    isolate(measure(daily.precipitation_probability_max[index], "٪")));
  item.append(name, weather, range, precipitation);
  return item;
}

// تازگی داده در کنار کارت اصلی مشخص می‌شود و دادهٔ قدیمی برچسب مستقل دارد.
function renderSource(source, receivedAt) {
  const note = elements["source-note"];
  const minutes = Math.max(0, Math.floor((Date.now() - receivedAt) / 60000));
  const age = minuteFormat.format(minutes) + " دقیقه پیش دریافت شده است.";
  note.hidden = source === "live";
  note.replaceChildren();
  if (source === "cache") note.replaceChildren("از حافظهٔ موقت • " + age);
  if (source === "stale") note.replaceChildren(makeElement("strong", "stale-tag", "دادهٔ قدیمی"), age);
}

// تغییر واحد یا انتخاب شهر، بخش‌های وابسته به داده را دوباره می‌سازد.
function renderWeather() {
  const weather = state.weather;
  const hero = elements["current-card"];
  elements.forecast.hidden = !weather;
  if (!weather) {
    hero.className = "hero hero--intro";
    hero.setAttribute("aria-labelledby", "hero-title");
    elements.intro.hidden = false;
    elements.current.hidden = true;
    elements["source-note"].hidden = true;
    elements["source-note"].replaceChildren();
    elements["forecast-grid"].replaceChildren();
    return;
  }
  renderCurrent(weather.city, weather.data.current);
  renderSource(weather.source, weather.receivedAt);
  const daily = weather.data.daily;
  elements["forecast-grid"].replaceChildren(...daily.time.slice(0, 7).map((date, index) =>
    buildDay(daily, date, index)));
}

// اولین گزینه کش تازه است. در صورت شکست دریافت، فقط کش همان مختصات نمایش داده می‌شود.
async function loadWeather(city, geocodingWarning = "") {
  // هوا و تصویر مستقل دریافت می‌شوند و خطای تصویر وضعیت درخواست هوا را عوض نمی‌کند.
  void showCityPhoto(city).catch(() => {});
  const cached = readForecast(city);
  let result = cached;
  let source = "cache";

  if (!cached || Date.now() - cached.receivedAt >= CACHE_LIFETIME) {
    const loading = "در حال دریافت وضعیت هوای " + city.name + "…";
    setMessage([geocodingWarning, loading].filter(Boolean).join(" "), "loading");
    try {
      const data = await fetchForecast(city);
      result = { data, receivedAt: Date.now() };
      writeStorage("forecast:" + cityKey(city), result);
      source = "live";
    } catch {
      const warning = cached
        ? "دریافت وضعیت تازهٔ هوا ممکن نشد. آخرین دادهٔ ذخیره‌شدهٔ همین شهر نمایش داده می‌شود."
        : "دریافت وضعیت هوا ممکن نشد. " + city.name + " (" + countryName(city) + ") پیدا شد، اما سرویس پیش‌بینی پاسخ قابل استفاده‌ای نداد.";
      setMessage([geocodingWarning, warning].filter(Boolean).join(" "), "error", city);
      if (!cached) return;
      source = "stale";
    }
  }

  state.weather = { city, ...result, source };
  rememberCity(city);
  renderWeather();
  renderRecent();
  if (source !== "stale") setMessage(geocodingWarning, geocodingWarning ? "error" : "");
  elements["city-name"].focus({ preventScroll: true });
}

// جست‌وجوی خالی، بدون نتیجه، تک‌نتیجه و چندنتیجه هر کدام مسیر مشخص دارند.
async function onSearch(event) {
  event.preventDefault();
  if (state.busy) return;
  const input = elements["city-input"];
  const query = input.value.trim().normalize("NFC").replace(/ي/g, "ی").replace(/ك/g, "ک");
  renderOptions();
  state.searchWarning = "";
  if (!query) {
    setMessage("لطفاً نام شهر را وارد کنید.", "error");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  input.removeAttribute("aria-invalid");
  state.weather = null;
  clearCityPhoto();
  renderWeather();
  renderRecent();
  setBusy(true);
  setMessage("در حال جست‌وجوی شهر…", "loading");
  try {
    const key = queryKey(query);
    let cities;
    try {
      cities = await searchCities(query);
      if (cities.length) rememberSearch(key, cities);
    } catch {
      cities = reusableSearch(key);
      if (cities.length) {
        state.searchWarning = "سرویس جست‌وجو در دسترس نیست. از نتایج ذخیره‌شدهٔ همین جست‌وجو استفاده شد.";
      } else {
        cities = await searchIranIndex(placeNameKey(query));
        if (!cities.length) {
          setMessage("ارتباط با سرویس جست‌وجوی شهر برقرار نشد. دوباره تلاش کنید.", "error");
          return;
        }
        state.searchWarning = GEOCODING_LOCAL_WARNING;
      }
    }

    if (cities.length === 0) {
      setMessage("شهری با این نام پیدا نشد", "error");
    } else if (cities.length === 1) {
      await loadWeather(cities[0], state.searchWarning);
    } else {
      setMessage(state.searchWarning, state.searchWarning ? "error" : "");
      renderOptions(cities);
      elements["results-heading"].focus({ preventScroll: true });
    }
  } finally {
    setBusy(false);
  }
}

// انتخاب مستقیم شهر از نتایج یا تاریخچه، بدون تماس با سرویس نام‌یابی انجام می‌شود.
async function openCity(city, warning = "") {
  if (state.busy || !city) return;
  elements["city-input"].value = city.name;
  elements["city-input"].removeAttribute("aria-invalid");
  renderOptions();
  state.weather = null;
  renderWeather();
  renderRecent();
  setBusy(true);
  try {
    await loadWeather(city, warning);
  } finally {
    setBusy(false);
  }
}

// کلیک روی نتیجهٔ شهر را از کل فهرست دریافت می‌کند.
function onResultClick(event) {
  const button = event.target.closest(".result-button");
  if (button) void openCity(state.candidates[Number(button.value)], state.searchWarning);
}

// کلیک روی یکی از شهرهای قبلی، انتخاب را مستقیم به بخش هوا می‌برد.
function onRecentClick(event) {
  const button = event.target.closest(".recent-button");
  if (button) void openCity(state.recent[Number(button.value)]);
}

// برای تلاش دوباره، مختصات شهرِ پیدا‌شده را مستقیماً به پیش‌بینی می‌فرستد.
function onForecastRetry() {
  if (state.retryCity) void openCity(state.retryCity);
}

// اعتبارسنجی اولیه پس از اصلاح ورودی به‌روز می‌شود.
function onInput() {
  if (!elements["city-input"].hasAttribute("aria-invalid")) return;
  elements["city-input"].removeAttribute("aria-invalid");
  setMessage();
}

// تغییر واحد هیچ ابزار شبکه‌ای را فراخوانی نمی‌کند و پس از بارگذاری می‌ماند.
function onUnitChange() {
  state.unit = state.unit === "c" ? "f" : "c";
  writeStorage("unit", state.unit);
  renderUnit();
  if (state.weather) renderWeather();
}

elements["city-name"].tabIndex = -1;
elements["results-heading"].tabIndex = -1;
elements["search-form"].addEventListener("submit", onSearch);
elements["city-input"].addEventListener("input", onInput);
elements["city-results"].addEventListener("click", onResultClick);
elements["recent-cities"].addEventListener("click", onRecentClick);
elements["forecast-retry"].addEventListener("click", onForecastRetry);
elements["unit-toggle"].addEventListener("click", onUnitChange);
renderUnit();
renderRecent();
