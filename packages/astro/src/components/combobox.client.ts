import TomSelect from "tom-select";

/**
 * The element Tom Select will take over.
 *
 * Spelled as the constructor's own parameter rather than as
 * `HTMLSelectElement`, because this file is checked against the Worker's
 * ambient types as well as the DOM's and the two declare an incompatible
 * `Element` — HTMLRewriter's `remove()` returns an Element, the DOM's returns
 * void. Anything named in terms of the DOM's element hierarchy fails to
 * satisfy the library's own types under that merge.
 */
type ComboboxSelect = Exclude<ConstructorParameters<typeof TomSelect>[0], string>;

/**
 * Enhances every <select data-combobox> on the page.
 *
 * The native <select> stays in the DOM and keeps its name, so the form posts
 * exactly what it posted before and a browser that never runs this still gets
 * a working control. That is the whole reason the component renders a real
 * select rather than a div: the no-JS path isn't a fallback bolted on, it's
 * what the markup already is.
 */
export function mountComboboxes(): void {
  for (const node of document.querySelectorAll("select[data-combobox]")) {
    const select = node as unknown as ComboboxSelect;

    // Astro hoists this module once per page, but a page can render the
    // component many times and mounting twice leaves two controls behind.
    if (select.dataset.comboboxMounted === "1") continue;
    select.dataset.comboboxMounted = "1";

    const combobox = new TomSelect(select, {
      allowEmptyOption: true,
      maxOptions: null,
      create: false,
      // A table scrolls sideways (Table.astro), which would cut off a list opening inside it.
      dropdownParent: select.closest(".table-scroll") ? "body" : undefined,
      onDropdownOpen(dropdown: HTMLElement) {
        dropdown.querySelector(".option.selected")?.scrollIntoView({ block: "nearest" });
      },
      // Spread rather than a `controlInput: searchable ? undefined : null`
      // ternary: the settings object is merged over the defaults key by key, so
      // naming the key at all — even as undefined — is what turns the search
      // input off, and the ternary silently disabled it for every list.
      ...(select.dataset.search === "1" ? {} : { controlInput: null }),
    });

    // An empty option stands as the control's placeholder, which the stylesheet hides in the list
    // while it's the one chosen. It stays there for the arrow keys to start from, and so that Enter
    // keeps it rather than choosing the first of the others. A search never finds it.
    if (combobox.options[""]) {
      const searchOptions = combobox.search.bind(combobox);
      combobox.search = (query) => {
        const result = searchOptions(query);
        return query ? { ...result, items: result.items.filter(({ id }) => id !== "") } : result;
      };
      // Backspace goes back to it, where Tom Select would leave the control blank.
      combobox.settings.onDelete = () => {
        // Before what's typed, it has nothing to take away.
        if (combobox.inputValue() !== "") return false;
        const { closeAfterSelect } = combobox.settings;
        combobox.settings.closeAfterSelect = false;
        if (combobox.getValue() !== "") combobox.addItem("");
        combobox.settings.closeAfterSelect = closeAfterSelect;
        combobox.setActiveOption(combobox.getOption(""));
        return false;
      };
    }

    // What's typed stands in for what's chosen. "update" is Tom Select's own, for when it clears the
    // input itself.
    const search = combobox.control_input;
    const showTyping = () => combobox.wrapper.classList.toggle("is-typing", combobox.inputValue() !== "");
    for (const type of ["input", "update"]) search.addEventListener(type, showTyping);

    // Tom Select repoints the field's <label for> at whatever it focuses, and
    // with the search input off that is the control <div> — a `for` may only
    // name a labelable element, so take it off rather than leave it dangling.
    // Nothing is lost: the library binds its own click handler to the label,
    // and the control is named by the aria-labelledby it set alongside.
    const focusNode: Pick<ComboboxSelect, "tagName" | "id" | "setAttribute"> = combobox.focus_node;
    if (focusNode.tagName !== "INPUT") {
      document.querySelector(`label[for="${focusNode.id}"]`)?.removeAttribute("for");
    }
    // Tom Select leaves these on the <select> it hides, where no one focusing the control hears them.
    for (const name of ["aria-invalid", "aria-describedby"]) {
      const value = select.getAttribute(name);
      if (value !== null) focusNode.setAttribute(name, value);
    }
  }
}
