// Only loaded for catalogue previews. The sandboxed frame needs no credentials.
// The PDF service resolves the same relative URLs against its read-only copy.
const photos = import.meta.glob('./catalogue/*.jpg', {
  eager: true, import: 'default', query: '?inline'
})

export function embedPhotos(html) {
  return html.replace(/(<img\b[^>]*?\bsrc\s*=\s*["'])(catalogue\/(?:HT|PF)-\d{4}\.jpg)(?=["'])/gi,
    (match, prefix, path) => photos['./' + path] ? prefix + photos['./' + path] : match)
}
