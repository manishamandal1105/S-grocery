export function formatINR(amount, decimals = null) {
  const num = Number(Number(amount || 0).toFixed(2));
  if (decimals !== null && decimals !== undefined) {
    return `₹${num.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQty(qty, unit = '') {
  const num = Number(qty || 0);
  const formatted = Number.isInteger(num) ? String(num) : String(Number(num.toFixed(3)));
  return unit ? `${formatted} ${unit}` : formatted;
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const raw = String(dateStr).trim();
  const target = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : new Date(raw);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function daysSince(dateStr) {
  if (!dateStr) return 0;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return 0;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((now - target) / (1000 * 60 * 60 * 24)));
}

export function isToday(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function todayISO() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}
