/** Fetch Shows tab for ticket-notify dispatch (plain fetch, no Next cache). */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  const pushCell = () => {
    row.push(cell);
    cell = "";
  };
  const pushRow = () => {
    pushCell();
    if (row.length === 1 && row[0] === "") {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  const input = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") pushCell();
    else if (ch === "\r") {
      if (next === "\n") i++;
      pushRow();
    } else if (ch === "\n") pushRow();
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) pushRow();
  return rows;
}

function rowsToObjects(rows) {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((header, i) => {
      obj[header] = (cols[i] ?? "").trim();
    });
    return obj;
  });
}

/**
 * @param {string} spreadsheetId
 * @returns {Promise<Array<{
 *   id: string,
 *   date: string,
 *   dateIso: string,
 *   venue: string,
 *   city: string,
 *   ticketUrl: string | null,
 * }>>}
 */
export async function fetchShowsForNotify(spreadsheetId) {
  const id = String(spreadsheetId || "").trim();
  if (!id) return [];

  const params = new URLSearchParams({ tqx: "out:csv", sheet: "Shows" });
  const url = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?${params}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Shows sheet HTTP ${res.status}`);
  }
  const text = await res.text();
  if (text.trimStart().startsWith("<!DOCTYPE") || text.trimStart().startsWith("<html")) {
    throw new Error("Shows sheet returned HTML — check sharing");
  }

  const rows = rowsToObjects(parseCsv(text));
  return rows
    .filter(
      (row) =>
        (row.date ?? "").trim() ||
        (row.venue ?? "").trim() ||
        (row.city ?? "").trim(),
    )
    .map((row, index) => {
      const date = (row.date ?? "").trim();
      const dateIso = (row.dateIso ?? "").trim();
      const venue = (row.venue ?? "").trim();
      const city = (row.city ?? "").trim();
      const ticket = (row.ticketUrl ?? "").trim();
      const showId =
        dateIso && city
          ? `${city.toLowerCase().replace(/\s+/g, "-")}-${dateIso}`
          : `show-${index + 1}`;

      return {
        id: showId,
        date,
        dateIso: dateIso || date,
        venue,
        city,
        ticketUrl: ticket.length > 0 ? ticket : null,
      };
    });
}
