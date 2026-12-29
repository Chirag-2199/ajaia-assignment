// One schema for the browser editor, server-side import and server-side validation.
import StarterKit from '@tiptap/starter-kit';

export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false },
  }),
];

export const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };
