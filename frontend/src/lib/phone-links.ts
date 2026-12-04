/**
 * iOS turns numbers like weights and reps into tappable phone links unless the page has
 * `<meta name="format-detection" content="telephone=no">`. It's left off while signed out, to see
 * whether it hides iPhone's one-tap sign-in code (Grant, 2026-12-04): index.html adds it before
 * the first paint for anyone signed in, and the router calls this after a sign-in.
 *
 * Safari doesn't turn detection back on when the tag is removed, so signing out loads the
 * sign-in screen fresh (location.replace) instead of moving there within the app.
 */
export function stopPhoneLinks(doc: Document = document) {
  if (doc.head.querySelector('meta[name="format-detection"]')) return;
  const tag = doc.createElement("meta");
  tag.name = "format-detection";
  tag.content = "telephone=no";
  doc.head.append(tag);
}
