// ---------- small helpers ----------
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = MONTHS.map(name => name.slice(0, 3));
const DAYS = 365;

const clone = value => JSON.parse(JSON.stringify(value));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const finalYear = daily => daily.slice(-DAYS);
const capitalise = text => text[0].toUpperCase() + text.slice(1);
const lowerFirst = text => text.replace(/^[A-Z](?![A-Z])/, c => c.toLowerCase()); // keeps PIR and EPDM

// 1234.5 as "1,234.5", never "-0"
function formatNumber(value, digits = 0) {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return rounded.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
// [[key, items], ...] in the order in which the keys first appear
function groupBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups];
}
// Values inside a design by path, such as 'conditions.climate'
const getPath = (object, path) => path.split('.').reduce((o, key) => o?.[key], object);
function setPath(object, path, value) {
  const keys = path.split('.'),
    last = keys.pop();
  keys.reduce((o, key) => (o[key] ??= {}), object)[last] = value;
}
// The text as a number within the limits, or the fallback if it is not a number
function toNumber(value, fallback, min, max) {
  const number = value === '' || value == null ? NaN : Number(value);
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
}

// ---------- days of a simulation that starts in a given month ----------
const dayOfYear = (startMonth, day) => (HX.MON0[startMonth] + day) % DAYS;
function monthOfDay(startMonth, day) {
  const d = dayOfYear(startMonth, day);
  return HX.MON0.findLastIndex(firstDay => firstDay <= d);
}
function dateOfDay(startMonth, day) {
  const month = monthOfDay(startMonth, day);
  return `${dayOfYear(startMonth, day) - HX.MON0[month] + 1} ${MONTHS_SHORT[month]}`;
}
