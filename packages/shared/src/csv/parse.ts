// Steps 1–2: clean the text and split it into rows of cells.
// A small RFC 4180 parser, tolerant of what AI tools produce.

/** Strips the BOM, normalizes line endings and removes ``` fence lines. */
export function cleanText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*```/.test(line))
    .join('\n');
}

export type Delimiter = ',' | ';' | '\t';

/**
 * Guesses the delimiter from the first lines: the candidate that appears most
 * (outside quotes) on the line that looks most like a header.
 */
export function detectDelimiter(text: string): Delimiter {
  const lines = text.split('\n', 30).filter((l) => l.trim() !== '');
  let best: Delimiter = ',';
  let bestCount = 0;
  for (const d of [',', ';', '\t'] as const) {
    for (const line of lines) {
      let count = 0;
      let quoted = false;
      for (const ch of line) {
        if (ch === '"') quoted = !quoted;
        else if (ch === d && !quoted) count++;
      }
      if (count > bestCount) {
        best = d;
        bestCount = count;
      }
    }
  }
  return best;
}

export interface CsvRecord {
  cells: string[];
}

/**
 * Splits CSV text into records. Quoted cells may contain the delimiter, line
 * breaks and doubled quotes (""). A quote in the middle of an unquoted cell is
 * kept as a normal character. Blank lines are skipped.
 */
export function parseCsv(text: string, delimiter: Delimiter): CsvRecord[] {
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let cellStarted = false; // saw any character (or quotes) for the current cell
  let i = 0;

  const endCell = () => {
    cells.push(cell);
    cell = '';
    cellStarted = false;
  };
  const endRecord = () => {
    endCell();
    if (cells.some((c) => c.trim() !== '')) records.push({ cells });
    cells = [];
  };

  while (i < text.length) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell.trim() === '') {
      // Opening quote (spaces before it are dropped).
      quoted = true;
      cell = '';
      cellStarted = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      endCell();
      i++;
      continue;
    }
    if (ch === '\n') {
      endRecord();
      i++;
      continue;
    }
    cell += ch;
    cellStarted = true;
    i++;
  }
  if (cellStarted || cell !== '' || cells.length > 0) endRecord();
  return records;
}
