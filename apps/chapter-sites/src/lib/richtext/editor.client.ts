import { EditorState, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { DOMParser as PMDOMParser, type MarkType, type NodeType } from "prosemirror-model";
import { keymap } from "prosemirror-keymap";
import { baseKeymap, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { liftListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { richTextSchema } from "./prosemirrorSchema";
import { isAllowedHref } from "./schema";

interface ToolbarButton {
  label: string;
  title: string;
  command: Command;
}

function markActive(state: EditorState, type: MarkType): boolean {
  const { from, $from, to, empty } = state.selection;
  return empty
    ? Boolean(type.isInSet(state.storedMarks ?? $from.marks()))
    : state.doc.rangeHasMark(from, to, type);
}

/** Prompts for a URL and applies the link mark, refusing unsafe schemes. */
function linkCommand(type: MarkType): Command {
  return (state, dispatch) => {
    if (markActive(state, type)) {
      return toggleMark(type)(state, dispatch);
    }
    if (state.selection.empty) return false;
    if (!dispatch) return true;

    const href = window.prompt("Link URL (https://…, mailto:…, or /path)");
    if (href === null || href.trim() === "") return false;
    if (!isAllowedHref(href)) {
      window.alert("That link isn't allowed. Use an https://, mailto:, or /relative URL.");
      return false;
    }
    return toggleMark(type, { href: href.trim() })(state, dispatch);
  };
}

function buildToolbar(schema: typeof richTextSchema): ToolbarButton[] {
  const heading = (level: number): Command => setBlockType(schema.nodes.heading as NodeType, { level });

  return [
    { label: "B", title: "Bold", command: toggleMark(schema.marks.strong as MarkType) },
    { label: "I", title: "Italic", command: toggleMark(schema.marks.em as MarkType) },
    { label: "Link", title: "Add link", command: linkCommand(schema.marks.link as MarkType) },
    { label: "P", title: "Paragraph", command: setBlockType(schema.nodes.paragraph as NodeType) },
    { label: "H2", title: "Heading 2", command: heading(2) },
    { label: "H3", title: "Heading 3", command: heading(3) },
    { label: "• List", title: "Bullet list", command: wrapInList(schema.nodes.bullet_list as NodeType) },
    {
      label: "1. List",
      title: "Numbered list",
      command: wrapInList(schema.nodes.ordered_list as NodeType),
    },
    { label: "❝", title: "Quote", command: wrapIn(schema.nodes.blockquote as NodeType) },
  ];
}

/**
 * Upgrades a plain textarea into a ProseMirror editor.
 *
 * Progressive enhancement: the textarea is the no-JS fallback and posts plain
 * text under its own name. Once this runs it is disabled (so the browser stops
 * submitting it) and a hidden input carrying the JSON document takes over.
 * The server accepts either and re-validates whichever it gets.
 */
export function mountRichTextEditor(options: {
  mountId: string;
  textareaId: string;
  docFieldName: string;
}): void {
  const mount = document.getElementById(options.mountId);
  const textarea = document.getElementById(options.textareaId) as HTMLTextAreaElement | null;
  if (!mount || !textarea) return;

  // The stored document reaches the client on the mount element rather than
  // through an inline <script>: a `define:vars` script would put chapter-
  // controlled JSON inside a script body, where a literal `</script>` ends the
  // element early, and it would force the page's CSP to allow inline scripts.
  // As an attribute the same string is HTML-escaped and script-src stays 'self'.
  const initialDoc = mount.dataset.initialDoc ?? "";

  const form = textarea.closest("form");
  if (!form) return;

  let startDoc;
  try {
    const parsed = initialDoc ? JSON.parse(initialDoc) : null;
    if (parsed) {
      startDoc = richTextSchema.nodeFromJSON(parsed);
    } else {
      // Seed from the fallback textarea. The text has to be wrapped in an
      // element first: DOMParser.parse() walks the *children* of what it's
      // given, and a bare text node has none — passing one straight in
      // silently yields an empty document and drops the textarea's contents.
      const container = document.createElement("div");
      container.appendChild(document.createTextNode(textarea.value));
      startDoc = PMDOMParser.fromSchema(richTextSchema).parse(container);
    }
  } catch {
    // A malformed stored document must not brick the admin page.
    startDoc = undefined;
  }

  const hidden = document.createElement("input");
  hidden.type = "hidden";
  hidden.name = options.docFieldName;
  form.appendChild(hidden);

  // Tells the server the editor is running, so an empty document is stored as
  // an empty document rather than being mistaken for "the editor never loaded"
  // and falling back to the (now stale) textarea. See src/actions/design.ts.
  const activeMarker = document.createElement("input");
  activeMarker.type = "hidden";
  activeMarker.name = "richTextEditorActive";
  activeMarker.value = "1";
  form.appendChild(activeMarker);

  const listKeymap = keymap({
    Enter: splitListItem(richTextSchema.nodes.list_item as NodeType),
    "Shift-Tab": liftListItem(richTextSchema.nodes.list_item as NodeType),
    "Mod-z": undo,
    "Mod-y": redo,
    "Shift-Mod-z": redo,
    "Mod-b": toggleMark(richTextSchema.marks.strong as MarkType),
    "Mod-i": toggleMark(richTextSchema.marks.em as MarkType),
  });

  const view = new EditorView(mount, {
    state: EditorState.create({
      doc: startDoc,
      schema: richTextSchema,
      plugins: [history(), listKeymap, keymap(baseKeymap)],
    }),
  });

  const toolbar = document.createElement("div");
  toolbar.className = "rich-text-toolbar";
  for (const button of buildToolbar(richTextSchema)) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = button.label;
    el.title = button.title;
    el.addEventListener("click", (event) => {
      event.preventDefault();
      button.command(view.state, view.dispatch, view);
      view.focus();
    });
    toolbar.appendChild(el);
  }
  mount.parentElement?.insertBefore(toolbar, mount);

  const syncHidden = () => {
    hidden.value = JSON.stringify(view.state.doc.toJSON());
  };
  syncHidden();
  form.addEventListener("submit", syncHidden);

  // Disabled controls are omitted from the submission, so the fallback text
  // field can't race the JSON document.
  //
  // Its label stays: the two share one, and it names the editor that has just
  // replaced the textarea as truly as it named the textarea. Only the `for`
  // goes stale, pointing at something no longer on the page — which costs a
  // click target that an editor a few pixels below answers anyway.
  textarea.disabled = true;
  textarea.hidden = true;
}
