// The rich editor's document shape (option C, owner 18 Dec). Every node and mark here has a Markdown
// spelling in markdownDoc.ts; anything else in a note is kept as a raw block, shown as written.
import { Schema, type DOMOutputSpec } from 'prosemirror-model';

export const richSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      content: 'inline*',
      group: 'block',
      parseDOM: [{ tag: 'p' }],
      toDOM: (): DOMOutputSpec => ['p', 0],
    },
    heading: {
      attrs: { level: { default: 1 } },
      content: 'inline*',
      group: 'block',
      defining: true,
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (n): DOMOutputSpec => [`h${n.attrs.level}`, 0],
    },
    blockquote: {
      content: 'block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'blockquote' }],
      toDOM: (): DOMOutputSpec => ['blockquote', 0],
    },
    horizontal_rule: {
      group: 'block',
      parseDOM: [{ tag: 'hr' }],
      toDOM: (): DOMOutputSpec => ['hr'],
    },
    code_block: {
      attrs: { params: { default: '' } },
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
      toDOM: (): DOMOutputSpec => ['pre', ['code', 0]],
    },
    bullet_list: {
      attrs: { tight: { default: true }, bullet: { default: '-' } },
      content: 'list_item+',
      group: 'block',
      parseDOM: [{ tag: 'ul' }],
      toDOM: (n): DOMOutputSpec => ['ul', { 'data-tight': n.attrs.tight ? 'true' : null }, 0],
    },
    ordered_list: {
      attrs: { order: { default: 1 }, tight: { default: true }, delim: { default: '.' } },
      content: 'list_item+',
      group: 'block',
      parseDOM: [{ tag: 'ol', getAttrs: (d) => ({ order: Number((d as HTMLElement).getAttribute('start') ?? 1) || 1 }) }],
      toDOM: (n): DOMOutputSpec => ['ol', { start: n.attrs.order === 1 ? null : n.attrs.order }, 0],
    },
    list_item: {
      // checked: null for a plain item, false/true for a task (- [ ] / - [x]).
      attrs: { checked: { default: null } },
      content: 'paragraph block*',
      defining: true,
      parseDOM: [{ tag: 'li', getAttrs: (d) => ({ checked: checkedOf(d as HTMLElement) }) }],
      toDOM: (n): DOMOutputSpec =>
        n.attrs.checked === null ? ['li', 0] : ['li', { class: 'task', 'data-checked': String(n.attrs.checked) }, 0],
    },
    // Markdown the editor doesn't model (tables, HTML, link definitions…): kept exactly as written.
    raw_block: {
      attrs: { text: { default: '' } },
      group: 'block',
      atom: true,
      selectable: true,
      parseDOM: [{ tag: 'pre.raw', getAttrs: (d) => ({ text: (d as HTMLElement).textContent ?? '' }) }],
      toDOM: (n): DOMOutputSpec => ['pre', { class: 'raw', contenteditable: 'false', title: 'Edit this part in Markdown' }, n.attrs.text],
    },
    text: { group: 'inline' },
    image: {
      inline: true,
      attrs: { src: {}, alt: { default: null }, title: { default: null } },
      group: 'inline',
      draggable: true,
      parseDOM: [
        {
          tag: 'img[src]',
          getAttrs: (d) => {
            const el = d as HTMLElement;
            return { src: el.getAttribute('src'), title: el.getAttribute('title'), alt: el.getAttribute('alt') };
          },
        },
      ],
      toDOM: (n): DOMOutputSpec => ['img', { src: n.attrs.src, alt: n.attrs.alt, title: n.attrs.title }],
    },
    hard_break: {
      inline: true,
      group: 'inline',
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM: (): DOMOutputSpec => ['br'],
    },
  },
  marks: {
    // Order matters: links sit outside, code innermost.
    link: {
      attrs: { href: {}, title: { default: null }, bare: { default: false } },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[href]',
          getAttrs: (d) => ({ href: (d as HTMLElement).getAttribute('href'), title: (d as HTMLElement).getAttribute('title') }),
        },
      ],
      toDOM: (m): DOMOutputSpec => ['a', { href: m.attrs.href, title: m.attrs.title }, 0],
    },
    text_color: {
      attrs: { color: {} },
      parseDOM: [{ tag: 'span[data-color]', getAttrs: (d) => ({ color: (d as HTMLElement).getAttribute('data-color') }) }],
      toDOM: (m): DOMOutputSpec => ['span', { 'data-color': m.attrs.color, style: `color:${m.attrs.color}` }, 0],
    },
    mark_color: {
      attrs: { background: {} },
      parseDOM: [{ tag: 'mark[data-bg]', getAttrs: (d) => ({ background: (d as HTMLElement).getAttribute('data-bg') }) }],
      toDOM: (m): DOMOutputSpec => ['mark', { 'data-bg': m.attrs.background, style: `background:${m.attrs.background}` }, 0],
    },
    highlight: {
      parseDOM: [{ tag: 'mark' }],
      toDOM: (): DOMOutputSpec => ['mark', { class: 'hl' }, 0],
    },
    strong: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: (d) => (d as HTMLElement).style.fontWeight !== 'normal' && null }],
      toDOM: (): DOMOutputSpec => ['strong', 0],
    },
    em: {
      parseDOM: [{ tag: 'em' }, { tag: 'i' }],
      toDOM: (): DOMOutputSpec => ['em', 0],
    },
    underline: {
      parseDOM: [{ tag: 'u' }],
      toDOM: (): DOMOutputSpec => ['u', 0],
    },
    strike: {
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }],
      toDOM: (): DOMOutputSpec => ['s', 0],
    },
    code: {
      parseDOM: [{ tag: 'code' }],
      toDOM: (): DOMOutputSpec => ['code', 0],
    },
  },
});

function checkedOf(el: HTMLElement): boolean | null {
  const v = el.getAttribute('data-checked');
  return v === 'true' ? true : v === 'false' ? false : null;
}
