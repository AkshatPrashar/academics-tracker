import { parse } from 'csv-parse/sync';

const norm = (k) => String(k || '').toLowerCase().replace(/[^a-z]/g, '');
const KEYS = { name: 'name', email: 'email', role: 'role', year: 'year', section: 'section', rollno: 'rollNo', roll: 'rollNo', password: 'password' };

/**
 * Parse a users CSV. Header row required. Recognised columns (any order, case-insensitive):
 * name, email, role, year, section, rollNo, password. Unknown columns are ignored.
 */
export function parseUsersCsv(text) {
  const records = parse(String(text || ''), {
    columns: (header) => header.map((h) => KEYS[norm(h)] || norm(h)),
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    bom: true,
  });
  return records.map((r, i) => ({
    row: i + 2,
    name: r.name || '',
    email: (r.email || '').toLowerCase(),
    role: (r.role || '').toLowerCase() || undefined,
    year: r.year ? Number(r.year) : undefined,
    section: r.section || undefined,
    rollNo: r.rollNo || undefined,
    password: r.password || undefined,
  }));
}
