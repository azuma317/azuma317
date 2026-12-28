// Replaces the text between two markers and leaves everything else untouched.
// Throws when the markers are missing or out of order, so a broken README is never written.
export function replaceSection(text, { open, close }, content) {
  const start = text.indexOf(open);
  if (start === -1) throw new Error(`Marker not found: ${open}`);
  const contentStart = start + open.length;
  const end = text.indexOf(close, contentStart);
  if (end === -1) throw new Error(`Marker not found after ${open}: ${close}`);
  return `${text.slice(0, contentStart)}\n${content}\n${text.slice(end)}`;
}
