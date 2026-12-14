/** FNV-1a de 32 bits: identifica la versió del full de connectors. */
export function fnv1a(value) {
  const text = String(value ?? '');
  let hash = 0x811c9dc5;

  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}
