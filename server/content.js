import { getSchema } from '@tiptap/core';
import { extensions } from '../shared/extensions.js';
import { HttpError } from './errors.js';

const schema = getSchema(extensions);
export const MAX_CONTENT_BYTES = 1_000_000;
const SAFE_LINK = /^(https?:|mailto:|\/|#)/i;

/** Rejects anything the editor could not have produced; returns the JSON string to store. */
export function serializeContent(content) {
  let node;
  try {
    node = schema.nodeFromJSON(content);
    node.check();
  } catch {
    throw new HttpError(400, 'Document content is not valid.');
  }
  if (node.type.name !== 'doc') throw new HttpError(400, 'Document content is not valid.');
  node.descendants((child) => {
    for (const mark of child.marks) {
      if (mark.type.name === 'link' && !SAFE_LINK.test(mark.attrs.href ?? '')) {
        throw new HttpError(400, 'Document contains an unsupported link.');
      }
    }
  });
  const json = JSON.stringify(node.toJSON());
  if (Buffer.byteLength(json) > MAX_CONTENT_BYTES) {
    throw new HttpError(413, 'Document is too large (1 MB limit).');
  }
  return json;
}
