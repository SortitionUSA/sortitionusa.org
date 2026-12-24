import { baseKeymap, setBlockType, toggleMark } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import type { NodeType } from "prosemirror-model";
import { liftListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { EditorState, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { normalizeHref, readRichText, richTextLength, type RichTextDoc } from "./document";
import { editorSchema } from "./editorSchema";

const { nodes, marks } = editorSchema;

/** The mark a toolbar button turns on and off, or the block it makes of the selection. */
type Tool = keyof typeof marks | "heading" | "bullet_list" | "ordered_list";

/** Whether the selection starts in a block of this type, at any depth. */
function within(state: EditorState, type: NodeType): boolean {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type === type) return true;
  }
  return false;
}

function isActive(state: EditorState, tool: Tool): boolean {
  if (!(tool in marks)) return within(state, nodes[tool as keyof typeof nodes]);
  const mark = marks[tool as keyof typeof marks];
  const { from, to, empty, $from } = state.selection;
  return empty
    ? Boolean(mark.isInSet(state.storedMarks ?? $from.marks()))
    : state.doc.rangeHasMark(from, to, mark);
}

/** Puts the selection in a list of this type: out of it if it's in one, and across from the other kind. */
function toggleList(type: NodeType): Command {
  return (state, dispatch) => {
    if (within(state, type)) return liftListItem(nodes.list_item)(state, dispatch);
    const other = type === nodes.bullet_list ? nodes.ordered_list : nodes.bullet_list;
    if (!within(state, other)) return wrapInList(type)(state, dispatch);
    // Lists don't nest, so the one it's in is the outermost block.
    dispatch?.(state.tr.setNodeMarkup(state.selection.$from.before(1), type));
    return true;
  };
}

/** Takes the link off the selection, or with nothing selected, off the whole link the cursor is in. */
const removeLink: Command = (state, dispatch) => {
  let { from, to } = state.selection;
  const { $from, empty } = state.selection;
  if (empty) {
    const link = marks.link.isInSet($from.marks());
    if (!link) return false;
    const linked = (index: number) => link.isInSet($from.parent.child(index).marks);
    let first = $from.index();
    // Between two nodes the marks are those of the one before.
    if (first > 0 && (first === $from.parent.childCount || !linked(first))) first--;
    let last = first;
    while (first > 0 && linked(first - 1)) first--;
    while (last + 1 < $from.parent.childCount && linked(last + 1)) last++;
    from = $from.posAtIndex(first);
    to = $from.posAtIndex(last + 1);
  }
  dispatch?.(state.tr.removeMark(from, to, marks.link));
  return true;
};

const COMMANDS: Record<Tool, Command> = {
  strong: toggleMark(marks.strong),
  em: toggleMark(marks.em),
  link: removeLink,
  heading: (state, dispatch) =>
    setBlockType(within(state, nodes.heading) ? nodes.paragraph : nodes.heading)(state, dispatch),
  bullet_list: toggleList(nodes.bullet_list),
  ordered_list: toggleList(nodes.ordered_list),
};

const lineBreak: Command = (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());
  return true;
};

const KEYS = keymap({
  Enter: splitListItem(nodes.list_item),
  "Shift-Enter": lineBreak,
  "Mod-z": undo,
  "Shift-Mod-z": redo,
  "Mod-y": redo,
  "Mod-b": COMMANDS.strong,
  "Mod-i": COMMANDS.em,
  // At the start of an item, out of the list, as in a word processor.
  Backspace: (state, dispatch) => {
    const { empty, $from } = state.selection;
    return empty && $from.parentOffset === 0 && liftListItem(nodes.list_item)(state, dispatch);
  },
});

/**
 * Stands an editor in for each RichTextArea's <textarea>, which stays in the
 * form, hidden: the editor's document replaces its value as the form is sent.
 */
export function mountRichTextAreas(): void {
  for (const root of document.querySelectorAll<HTMLElement>("[data-rich-text]")) {
    if (root.dataset.richTextMounted) continue;
    root.dataset.richTextMounted = "1";
    mount(root);
  }
}

function mount(root: HTMLElement): void {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const textarea = find<HTMLTextAreaElement>("textarea");
  const tools = find("[data-rich-text-tools]");
  const linkForm = find("[data-rich-text-link]");
  const linkInput = find<HTMLInputElement>("[data-rich-text-link] input");
  const count = find("[data-rich-text-count]");
  const buttons = [...tools.querySelectorAll<HTMLButtonElement>("[data-tool]")];
  const form = textarea.form;
  const limit = textarea.maxLength;
  const label = textarea.labels[0];

  const initial = JSON.parse(root.dataset.richText!) as RichTextDoc;

  const attributes: Record<string, string> = {
    role: "textbox",
    "aria-multiline": "true",
    "data-placeholder": textarea.placeholder,
    style: `--rows: ${textarea.rows}`,
  };
  if (label) {
    label.id ||= `${textarea.id}-label`;
    attributes["aria-labelledby"] = label.id;
  }

  // Read as the server reads it, so both count the same.
  const lengthOf = (state: EditorState) => richTextLength(readRichText(JSON.stringify(state.doc)));
  const tooLong = (state: EditorState) => limit >= 0 && lengthOf(state) > limit;
  const isBlank = ({ doc }: EditorState) =>
    doc.childCount === 1 && doc.firstChild!.type === nodes.paragraph && doc.firstChild!.childCount === 0;

  const refresh = () => {
    const { state } = view;
    // There is nothing left for the address to link.
    if (state.selection.empty) linkForm.hidden = true;
    for (const button of buttons) {
      const tool = button.dataset.tool as Tool;
      const active = isActive(state, tool);
      button.setAttribute("aria-pressed", String(active));
      button.disabled = tool === "link" ? !active && state.selection.empty : !COMMANDS[tool](state);
    }
    count.textContent = tooLong(state)
      ? `${lengthOf(state).toLocaleString("en-US")} / ${limit.toLocaleString("en-US")}`
      : "";
  };

  const view: EditorView = new EditorView(
    { mount: find("[data-rich-text-surface]") },
    {
      state: EditorState.create({
        schema: editorSchema,
        doc: initial.content.length ? editorSchema.nodeFromJSON(initial) : undefined,
        plugins: [history(), KEYS, keymap(baseKeymap)],
      }),
      // Given to ProseMirror rather than set on its element, which it watches for changes.
      attributes: (state) => ({
        ...attributes,
        class: `field rich-text rich-text-editor${isBlank(state) ? " is-blank" : ""}`,
        "aria-invalid": String(tooLong(state)),
      }),
      dispatchTransaction(transaction) {
        view.updateState(view.state.apply(transaction));
        refresh();
      },
    },
  );

  const showLinkForm = (shown: boolean) => {
    linkForm.hidden = !shown;
    linkInput.value = "";
    linkInput.setCustomValidity("");
    if (shown) linkInput.focus();
    else view.focus();
  };
  const addLink = () => {
    const href = normalizeHref(linkInput.value);
    if (!href) {
      linkInput.setCustomValidity("Not a web address");
      linkInput.reportValidity();
      return;
    }
    const { from, to } = view.state.selection;
    view.dispatch(view.state.tr.addMark(from, to, marks.link.create({ href })));
    showLinkForm(false);
  };

  // Pressing a button leaves the selection it acts on where it is.
  tools.addEventListener("mousedown", (event) => event.preventDefault());
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const tool = button.dataset.tool as Tool;
      if (tool === "link" && !isActive(view.state, tool)) {
        showLinkForm(linkForm.hidden === true);
        return;
      }
      COMMANDS[tool](view.state, view.dispatch, view);
      view.focus();
    });
  }
  linkInput.addEventListener("input", () => linkInput.setCustomValidity(""));
  linkForm.addEventListener("keydown", (event) => {
    if (event.key === "Escape") showLinkForm(false);
    if (event.key === "Enter" && event.target === linkInput) {
      event.preventDefault();
      addLink();
    }
  });
  find("[data-rich-text-link] button").addEventListener("click", addLink);
  label?.addEventListener("click", () => view.focus());

  form?.addEventListener("submit", (event) => {
    if (!tooLong(view.state)) return;
    event.preventDefault();
    view.focus();
  });
  form?.addEventListener("formdata", (event) => {
    event.formData.set(textarea.name, JSON.stringify(view.state.doc));
  });

  textarea.hidden = true;
  tools.hidden = false;
  refresh();
}
