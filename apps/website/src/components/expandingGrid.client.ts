/**
 * Opens one tile's panel at a time, under the row of the grid its tile is in: the about page's
 * people (PeopleGrid.astro) and the library's items (LibraryGrid.astro). The markup and the
 * styles it relies on are site.css's `.expanding-grid`.
 *
 * A panel's player is an iframe with no `src` until it first opens, only `data-src`: hidden
 * panels are still laid out, so a lazy iframe in each would load on the page's load, every one.
 *
 * Which row that is depends on how many tiles fit across, so the panel is moved there when it
 * opens and again when the grid's width changes. Without this script each tile stays a link to
 * its panel, which follows the grid.
 */

interface Tile {
  toggle: HTMLElement;
  tile: HTMLElement;
  panel: HTMLElement;
}

export function mountExpandingGrids(): void {
  for (const grid of document.querySelectorAll<HTMLElement>("[data-expanding-grid]")) {
    if (grid.dataset.mounted) continue;
    grid.dataset.mounted = "true";

    const tiles: Tile[] = [];
    for (const toggle of grid.querySelectorAll<HTMLElement>("[data-expanding-toggle]")) {
      const panel = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
      if (!panel) continue;
      // A link in the markup, for a browser without the script; a button here.
      toggle.setAttribute("role", "button");
      toggle.setAttribute("aria-expanded", "false");
      panel.inert = true;
      tiles.push({ toggle, tile: toggle.parentElement!, panel });
    }

    // Tiles fill the grid's columns in order, and panels span whole rows, so a tile's row and
    // column follow from its place in the list.
    let columns = 1;
    const measure = () => (columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    measure();
    const rowOf = (index: number) => Math.floor(index / columns);

    let open: number | null = null;

    // The panel goes after the last tile in the chosen one's row, only moved when it isn't there
    // already, since a move restarts its opening. Narrower than the grid, it is centered under
    // the row, but never so far that the chosen tile stands past its edge: it shifts toward the
    // tile just enough to sit under all of it, and is squared off where their edges meet.
    const place = (index: number) => {
      const { panel, tile } = tiles[index];
      const last = tiles[Math.min((rowOf(index) + 1) * columns, tiles.length) - 1].tile;
      if (panel.previousElementSibling !== last) {
        grid.insertBefore(panel, last.nextSibling);
        // A moved element has no style yet to transition from, so it would open in one jump:
        // giving it its closed one first lets it unfold.
        void panel.offsetHeight;
      }
      const area = grid.getBoundingClientRect();
      const under = tile.getBoundingClientRect();
      const width = panel.offsetWidth;
      const centered = (area.width - width) / 2;
      const from = under.left - area.left;
      const to = under.right - area.left;
      const left = Math.min(Math.max(centered, to - width), from);
      panel.style.setProperty("--panel-shift", `${left - centered}px`);
      panel.classList.toggle("joins-start", Math.abs(left - from) < 1);
      panel.classList.toggle("joins-end", Math.abs(left + width - to) < 1);
    };

    const setOpen = (index: number, isOpen: boolean) => {
      const { toggle, tile, panel } = tiles[index];
      toggle.setAttribute("aria-expanded", String(isOpen));
      tile.classList.toggle("is-open", isOpen);
      panel.classList.toggle("is-open", isOpen);
      panel.inert = !isOpen;
      if (!isOpen) return;
      for (const frame of panel.querySelectorAll<HTMLIFrameElement>("iframe[data-src]")) {
        frame.src = frame.dataset.src!;
        delete frame.dataset.src;
      }
    };

    const choose = (index: number) => {
      const previous = open;
      open = previous === index ? null : index;
      // Another in the same row takes the open panel's place at once, rather than one closing
      // under the other as it opens. Their tiles still change over as usual.
      const swapping = open !== null && previous !== null && rowOf(open) === rowOf(previous);
      grid.classList.toggle("is-swapping", swapping);

      if (previous !== null) setOpen(previous, false);
      if (open !== null) {
        place(open);
        setOpen(open, true);
      }

      if (swapping) {
        void grid.offsetHeight; // commits the swap before the transition is back
        grid.classList.remove("is-swapping");
      }
    };

    tiles.forEach(({ toggle }, index) => {
      toggle.addEventListener("click", (event) => {
        event.preventDefault();
        choose(index);
      });
      // A button is pressed with the space bar too, which a link ignores.
      toggle.addEventListener("keydown", (event) => {
        if (event.key !== " ") return;
        event.preventDefault();
        choose(index);
      });
    });

    grid.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || open === null) return;
      const { toggle } = tiles[open];
      choose(open);
      toggle.focus();
    });

    // Only a change of width can change the columns; the grid's height changes on every frame of
    // a panel opening.
    let width = 0;
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      measure();
      if (open !== null) place(open);
    }).observe(grid);

    // A link to one tile's panel opens it.
    const linked = tiles.findIndex(({ panel }) => `#${panel.id}` === location.hash);
    if (linked !== -1) choose(linked);
  }
}
