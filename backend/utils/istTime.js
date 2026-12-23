export function getIstDateTimeStrings(date = new Date()) {
  const istMs = date.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const min = String(ist.getUTCMinutes()).padStart(2, '0');
  const sec = String(ist.getUTCSeconds()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${min}`,
    dateTimeDisplay: `${dd} ${monthNames[ist.getUTCMonth()]} ${yyyy}, ${hh}:${min}:${sec} IST`,
  };
}

export function formatUtcToIst(isoOrSql) {
  if (!isoOrSql) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(isoOrSql))
    ? String(isoOrSql).replace(' ', 'T') + 'Z'
    : String(isoOrSql);
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return null;
  return getIstDateTimeStrings(d).dateTimeDisplay;
}
