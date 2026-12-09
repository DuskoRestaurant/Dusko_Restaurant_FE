// Escapes text placed into template-string markup. Kept here so @dusko/ui does not depend on @dusko/core.
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
