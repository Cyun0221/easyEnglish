import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENV_PATH = process.env.LINGO_ENV_PATH?.trim() || path.join(ROOT_DIR, '.env');

export function loadEnvFile() {
  if (!fs.existsSync(ENV_PATH)) return;
  const raw = fs.readFileSync(ENV_PATH, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function setEnvKey(key: string, value: string) {
  let raw = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
  const re = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=.*$`, 'm');
  const line = `${key}=${value}`;
  if (re.test(raw)) {
    raw = raw.replace(re, line);
  } else {
    raw += (raw === '' || raw.endsWith('\n') ? '' : '\n') + line + '\n';
  }
  fs.writeFileSync(ENV_PATH, raw, 'utf8');
  try {
    fs.chmodSync(ENV_PATH, 0o600);
  } catch {
    // best effort on platforms without POSIX permissions
  }
  process.env[key] = value;
}

loadEnvFile();
