import { useEditorState } from '@tiptap/react';
import { Icon } from './ui.jsx';

const BUTTONS = [
  { label: 'B', title: 'Bold (Ctrl/Cmd+B)', name: 'bold', run: (c) => c.toggleBold(), className: 'b' },
  { label: 'I', title: 'Italic (Ctrl/Cmd+I)', name: 'italic', run: (c) => c.toggleItalic(), className: 'i' },
  { label: 'U', title: 'Underline (Ctrl/Cmd+U)', name: 'underline', run: (c) => c.toggleUnderline(), className: 'u' },
  { label: <Icon name="bullet" />, title: 'Bulleted list', name: 'bulletList', run: (c) => c.toggleBulletList() },
  { label: <Icon name="ordered" />, title: 'Numbered list', name: 'orderedList', run: (c) => c.toggleOrderedList() },
];

export default function Toolbar({ editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      level: [1, 2, 3].find((level) => editor.isActive('heading', { level })) ?? 0,
      active: Object.fromEntries(BUTTONS.map((b) => [b.name, editor.isActive(b.name)])),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <select
        aria-label="Text style"
        value={state.level}
        onChange={(e) => {
          const level = Number(e.target.value);
          level ? chain().setHeading({ level }).run() : chain().setParagraph().run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <span className="divider" />
      {BUTTONS.map((b) => (
        <button
          key={b.name}
          title={b.title}
          aria-label={b.title}
          aria-pressed={state.active[b.name]}
          className={b.className}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => b.run(chain()).run()}
        >
          {b.label}
        </button>
      ))}
      <span className="divider" />
      <button onClick={() => chain().undo().run()} disabled={!state.canUndo} aria-label="Undo" title="Undo"><Icon name="undo" /></button>
      <button onClick={() => chain().redo().run()} disabled={!state.canRedo} aria-label="Redo" title="Redo"><Icon name="redo" /></button>
    </div>
  );
}
