import fs from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';
import mammoth from 'mammoth';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

const ALLOWED_EXT = ['.pdf', '.docx', '.txt'];

export function getExtension(filename) {
  return path.extname(filename).toLowerCase();
}

export function validateFile(file) {
  const ext = getExtension(file.originalname);
  if (!ALLOWED_EXT.includes(ext)) {
    throw new Error(
      `Unsupported file type "${ext}". Allowed: PDF, DOCX, TXT`
    );
  }
}

export async function extractText(filePath, originalName) {
  const ext = getExtension(originalName);

  if (ext === '.txt') {
    const buf = await fs.readFile(filePath);
    return normalizeText(buf.toString('utf8'));
  }

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ path: filePath });
    return normalizeText(result.value);
  }

  if (ext === '.pdf') {
    const buf = await fs.readFile(filePath);
    const data = await pdfParse(buf);
    return normalizeText(data.text);
  }

  throw new Error(`Cannot parse file: ${originalName}`);
}

export function normalizeText(text) {
  return text.replace(/\s+/g, ' ').trim();
}
