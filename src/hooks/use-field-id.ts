import { useCallback, useId } from "react";

/**
 * Field ids unique to one form instance. After a client-side navigation Next keeps the previous
 * page hidden in the DOM, so fixed ids such as "title" would clash with the same form there
 * (labels then point at the hidden input and screen readers read the name twice).
 */
export function useFieldId(): (name: string) => string {
  const scope = useId();
  return useCallback((name: string) => `${scope}-${name}`, [scope]);
}
