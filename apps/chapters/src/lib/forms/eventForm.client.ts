import type TomSelect from "tom-select";
import { mountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { nearestOfferedPattern, recurrencePatternOptions } from "../events/recurrencePattern";

/**
 * Keeps the repeat pattern describing the date that's actually in the form.
 *
 * "Same weekday position" means the 2nd Tuesday only while the date is a 2nd
 * Tuesday, and "last of the month" isn't on offer at all unless the date is
 * the last of its weekday — so the list is rebuilt from the date every time
 * the date changes. The same function builds the options the page renders, so
 * a browser that runs none of this gets the generic form of the same three.
 */

/** The <select> a combobox was built from, which holds its own instance. */
interface ComboboxSelect {
  tomselect?: TomSelect;
}

interface DateInput {
  value: string;
  addEventListener(type: "change", listener: () => void): void;
}

function syncPatternOptions(select: ComboboxSelect, date: string): void {
  const combobox = select.tomselect;
  if (!combobox) return;

  const options = recurrencePatternOptions(date || null);
  const offered = new Set<string>(options.map((option) => option.value));
  const chosen = String(combobox.getValue());

  options.forEach(({ value, label }, index) => {
    // `$order` is restated on every pass, and counts from one: the list sorts
    // on it, and an option that left and came back would otherwise sort after
    // the ones added while it was gone. Zero would read as "no order given".
    const option = { value, text: label, $order: index + 1 };
    if (combobox.options[value]) combobox.updateOption(value, option);
    else combobox.addOption(option);
  });
  for (const value of Object.keys(combobox.options)) {
    if (!offered.has(value)) combobox.removeOption(value);
  }

  // Dropping the chosen option drops the choice with it, and a control holding
  // nothing posts nothing — so the choice is re-made as near to the old one as
  // this date allows, rather than reset to the top of the list.
  const keep = nearestOfferedPattern(chosen, date || null);
  if (keep !== combobox.getValue()) combobox.setValue(keep, true);
  combobox.refreshOptions(false);
}

export function mountEventForm(): void {
  const startDate = document.getElementById("startDate") as unknown as DateInput | null;
  const pattern = document.getElementById("recurrencePattern") as unknown as ComboboxSelect | null;
  if (!startDate || !pattern) return;

  // The options are rewritten through the Tom Select instance the element
  // carries, so the control has to exist before this runs — and the order two
  // hoisted module scripts run in isn't ours to assume. Mounting is idempotent;
  // whichever script arrives first does the work.
  mountComboboxes();

  const sync = () => syncPatternOptions(pattern, startDate.value);
  startDate.addEventListener("change", sync);
  sync();
}
