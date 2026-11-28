/** Class composition shared by primitives without a UI dependency cycle. */
export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}
