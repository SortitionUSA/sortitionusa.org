/**
 * Reading the spreadsheets the imports take — the chapter sheet
 * (./chapters/csvImport.ts) and Squarespace's contacts export
 * (./accounts/contactCsv.ts) — by the same rules: fields as spreadsheets
 * quote them, columns found by header, and addresses checked alike.
 */

/**
 * Rows of fields. Quoted fields may hold the delimiter, newlines and doubled
 * quotes, as spreadsheets write them. Blank lines are dropped.
 */
export function parseDelimited(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const char = body[i]!;
    if (quoted) {
      if (char === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && body[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field);
  rows.push(row);
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/**
 * The cells of a row by the header naming their column, case and spacing
 * ignored, so a sheet's columns can come in any order; "" for a column the
 * sheet doesn't have.
 */
export function columnsOf(header: readonly string[]): {
  has: (name: string) => boolean;
  cell: (cells: readonly string[], name: string) => string;
} {
  const columns = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));
  return {
    has: (name) => columns.has(name.toLowerCase()),
    cell: (cells, name) => {
      const i = columns.get(name.toLowerCase());
      return i === undefined ? "" : (cells[i] ?? "").trim();
    },
  };
}

/** An address as the imports accept one: something@somewhere.tld, with nothing a list or a name could leave in it. */
export const EMAIL = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;

/** "rows 3, 9 and 12", for a list of a sheet's rows that may run to thousands. */
export function rowsPhrase(lines: readonly number[]): string {
  const SHOWN = 10;
  const shown = lines.slice(0, SHOWN).map(String);
  const more = lines.length - shown.length;
  if (lines.length === 1) return `row ${lines[0]}`;
  if (more > 0) return `rows ${shown.join(", ")} and ${more} more`;
  return `rows ${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}
