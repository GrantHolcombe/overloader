// Enter on a number field moves to the next one (weight → reps → sets) and closes the keyboard
// after the last, instead of submitting the form, which would log the entry by accident.
export function nextFieldOnEnter(event: KeyboardEvent) {
  if (event.key !== "Enter" || event.isComposing) return;
  const input = event.target as HTMLInputElement;
  event.preventDefault();
  const scope = input.form ?? input.closest("[role=dialog], dialog, main") ?? document;
  const fields = [...scope.querySelectorAll<HTMLInputElement>('input[type="number"]:not([disabled])')];
  const next = fields[fields.indexOf(input) + 1];
  if (next) next.focus();
  else input.blur();
}
