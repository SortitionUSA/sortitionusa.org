/**
 * Opens one advisor's bio at a time, under the row of the grid its tile is in (Advisors.astro).
 *
 * Which row that is depends on how many tiles fit across, so the bio is moved there when it
 * opens and again when the grid's width changes. Without this script each portrait stays a link
 * to its bio, which follows the grid.
 */

interface Advisor {
  toggle: HTMLElement;
  tile: HTMLElement;
  bio: HTMLElement;
}

export function mountAdvisors(): void {
  for (const grid of document.querySelectorAll<HTMLElement>("[data-advisors]")) {
    const advisors: Advisor[] = [];
    for (const toggle of grid.querySelectorAll<HTMLElement>("[data-advisor-toggle]")) {
      const bio = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
      if (!bio) continue;
      // A link in the markup, for a browser without the script; a button here.
      toggle.setAttribute("role", "button");
      toggle.setAttribute("aria-expanded", "false");
      bio.inert = true;
      advisors.push({ toggle, tile: toggle.parentElement!, bio });
    }

    // Tiles fill the grid's columns in order, and bios span whole rows, so a tile's row and
    // column follow from its place in the list.
    let columns = 1;
    const measure = () => (columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    measure();
    const rowOf = (index: number) => Math.floor(index / columns);

    let open: number | null = null;

    // The bio goes after the last tile in the chosen one's row, only moved when it isn't there
    // already, since a move restarts its opening. Narrower than the grid, it is centered under
    // the row, but never so far that the chosen tile stands past its edge: it shifts toward the
    // tile just enough to sit under all of it, and is squared off where their edges meet.
    const place = (index: number) => {
      const { bio, tile } = advisors[index];
      const last = advisors[Math.min((rowOf(index) + 1) * columns, advisors.length) - 1].tile;
      if (bio.previousElementSibling !== last) {
        grid.insertBefore(bio, last.nextSibling);
        // A moved element has no style yet to transition from, so it would open in one jump:
        // giving it its closed one first lets it unfold.
        void bio.offsetHeight;
      }
      const area = grid.getBoundingClientRect();
      const under = tile.getBoundingClientRect();
      const width = bio.offsetWidth;
      const centered = (area.width - width) / 2;
      const from = under.left - area.left;
      const to = under.right - area.left;
      const left = Math.min(Math.max(centered, to - width), from);
      bio.style.setProperty("--bio-shift", `${left - centered}px`);
      bio.classList.toggle("joins-start", Math.abs(left - from) < 1);
      bio.classList.toggle("joins-end", Math.abs(left + width - to) < 1);
    };

    const setOpen = (index: number, isOpen: boolean) => {
      const { toggle, tile, bio } = advisors[index];
      toggle.setAttribute("aria-expanded", String(isOpen));
      tile.classList.toggle("is-open", isOpen);
      bio.classList.toggle("is-open", isOpen);
      bio.inert = !isOpen;
    };

    const choose = (index: number) => {
      const previous = open;
      open = previous === index ? null : index;
      // Another in the same row takes the open bio's place at once, rather than one closing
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

    advisors.forEach(({ toggle }, index) => {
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
      const { toggle } = advisors[open];
      choose(open);
      toggle.focus();
    });

    // Only a change of width can change the columns; the grid's height changes on every frame of
    // a bio opening.
    let width = 0;
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      measure();
      if (open !== null) place(open);
    }).observe(grid);

    // A link to one advisor's bio opens it.
    const linked = advisors.findIndex(({ bio }) => `#${bio.id}` === location.hash);
    if (linked !== -1) choose(linked);
  }
}
