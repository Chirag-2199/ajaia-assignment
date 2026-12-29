import path from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { generateJSON } from '@tiptap/html/server';
import { extensions, EMPTY_DOC } from '../shared/extensions.js';
import { HttpError } from './errors.js';

export const MAX_UPLOAD_BYTES = 1_000_000;
export const SUPPORTED = ['.txt', '.md', '.docx'];

function decodeText(buffer) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new HttpError(400, 'File is not valid UTF-8 text.');
  }
  if (text.includes('\0')) throw new HttpError(400, 'File looks binary, not text.');
  return text;
}

function textToDoc(text) {
  const paragraphs = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  return {
    type: 'doc',
    content: paragraphs.map((line) =>
      line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' },
    ),
  };
}

// Parsing into the editor schema drops scripts, event handlers, images and tables.
const htmlToDoc = (html) => (html.trim() ? generateJSON(html, extensions) : EMPTY_DOC);

export async function importFile(filename, buffer) {
  const ext = path.extname(filename).toLowerCase();
  if (!SUPPORTED.includes(ext)) {
    throw new HttpError(415, `Unsupported file type. Use ${SUPPORTED.join(', ')}.`);
  }
  if (!buffer.length) throw new HttpError(400, 'File is empty.');

  let content;
  if (ext === '.txt') content = textToDoc(decodeText(buffer));
  else if (ext === '.md') content = htmlToDoc(marked.parse(decodeText(buffer)));
  else {
    let result;
    try {
      // Mammoth ignores underline unless it is mapped explicitly.
      result = await mammoth.convertToHtml({ buffer }, { styleMap: ['u => u'] });
    } catch {
      throw new HttpError(400, 'Could not read this .docx file. It may be corrupted.');
    }
    content = htmlToDoc(result.value);
  }
  const title = path.basename(filename, path.extname(filename)).trim().slice(0, 200);
  return { title: title || 'Imported document', content };
}
