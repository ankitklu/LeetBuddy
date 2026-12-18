// Safe rendering for model output: escape everything first (it must never become live HTML),
// then apply a little markdown. An unclosed ``` is treated as an open block so partial streams render.
export const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

export function formatMessage(content: string) {
  const blocks: string[] = []
  let html = escapeHtml(content).replace(/```[\w+-]*\n?([\s\S]*?)(?:```|$)/g, (_, codeText) => {
    blocks.push(`<pre class="bg-gray-800/50 p-2 rounded my-2 overflow-x-auto"><code>${codeText}</code></pre>`)
    return `\u0000${blocks.length - 1}\u0000`
  })
  html = html
    .replace(/`([^`\n]+)`/g, '<code class="bg-gray-700/50 px-1 py-0.5 rounded text-cyan-300">$1</code>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br />")
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)])
}
