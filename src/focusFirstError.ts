/** After a failed save, goes to the first field to fix. Waits one tick, so React has rendered the errors. */
export function focusFirstError() {
  setTimeout(() => document.querySelector<HTMLElement>('.field:has(.field-error) :is(input, select, textarea)')?.focus())
}
