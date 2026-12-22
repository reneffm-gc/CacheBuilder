export interface XmlNode {
  tag: string;
  localName: string;
  attrs: Record<string, string>;
  text: string;
  children: XmlNode[];
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeXmlEntities(input: string): string {
  if (!input.includes('&')) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity] ?? match;
  });
}

function getLocalName(tag: string): string {
  const colonIdx = tag.indexOf(':');
  return colonIdx >= 0 ? tag.slice(colonIdx + 1) : tag;
}

function isWhitespace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function parseAttributes(raw: string): { attrs: Record<string, string>; selfClosing: boolean } {
  const attrs: Record<string, string> = {};
  let i = 0;
  const len = raw.length;
  let selfClosing = false;

  while (i < len) {
    while (i < len && isWhitespace(raw.charCodeAt(i))) i++;
    if (i >= len) break;
    if (raw[i] === '/') {
      selfClosing = true;
      break;
    }

    const nameStart = i;
    while (i < len) {
      const ch = raw[i];
      if (ch === '=' || ch === '/' || ch === '>' || isWhitespace(raw.charCodeAt(i))) break;
      i++;
    }
    const name = raw.slice(nameStart, i);
    if (!name) break;

    while (i < len && isWhitespace(raw.charCodeAt(i))) i++;
    if (raw[i] !== '=') {
      attrs[name] = '';
      continue;
    }
    i++; // skip '='
    while (i < len && isWhitespace(raw.charCodeAt(i))) i++;

    const quote = raw[i];
    if (quote === '"' || quote === "'") {
      i++;
      const valStart = i;
      while (i < len && raw[i] !== quote) i++;
      attrs[name] = decodeXmlEntities(raw.slice(valStart, i));
      if (i < len) i++;
    } else {
      const valStart = i;
      while (i < len && !isWhitespace(raw.charCodeAt(i)) && raw[i] !== '/' && raw[i] !== '>') i++;
      attrs[name] = decodeXmlEntities(raw.slice(valStart, i));
    }
  }

  return { attrs, selfClosing };
}

/**
 * Lightweight pure-TypeScript XML parser supporting namespaces, attributes,
 * self-closing tags, comments, CDATA, DOCTYPE, and XML entities.
 */
export function parseXml(source: string): XmlNode {
  const src = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const len = src.length;
  let pos = 0;

  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;

  while (pos < len) {
    const lt = src.indexOf('<', pos);
    if (lt === -1) {
      if (stack.length > 0) {
        stack[stack.length - 1].text += decodeXmlEntities(src.slice(pos));
      }
      break;
    }

    if (lt > pos && stack.length > 0) {
      stack[stack.length - 1].text += decodeXmlEntities(src.slice(pos, lt));
    }

    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      if (end === -1) throw new Error('Unterminated XML comment.');
      pos = end + 3;
      continue;
    }

    if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9);
      if (end === -1) throw new Error('Unterminated XML CDATA section.');
      if (stack.length > 0) {
        stack[stack.length - 1].text += src.slice(lt + 9, end);
      }
      pos = end + 3;
      continue;
    }

    if (src.startsWith('<?', lt)) {
      const end = src.indexOf('?>', lt + 2);
      if (end === -1) throw new Error('Unterminated XML processing instruction.');
      pos = end + 2;
      continue;
    }

    if (src.startsWith('<!', lt)) {
      // DOCTYPE or other declaration (handles optional internal subset [...])
      let i = lt + 2;
      let bracketDepth = 0;
      let inQuote: string | null = null;
      while (i < len) {
        const ch = src[i];
        if (inQuote) {
          if (ch === inQuote) inQuote = null;
        } else if (ch === '"' || ch === "'") {
          inQuote = ch;
        } else if (ch === '[') {
          bracketDepth++;
        } else if (ch === ']') {
          bracketDepth = Math.max(0, bracketDepth - 1);
        } else if (ch === '>' && bracketDepth === 0) {
          break;
        }
        i++;
      }
      if (i >= len) throw new Error('Unterminated XML declaration.');
      pos = i + 1;
      continue;
    }

    if (src[lt + 1] === '/') {
      const gt = src.indexOf('>', lt + 2);
      if (gt === -1) throw new Error('Unterminated XML closing tag.');
      const closeTag = src.slice(lt + 2, gt).trim();
      if (stack.length === 0) {
        throw new Error(`Unexpected closing tag </${closeTag}>.`);
      }
      const popped = stack.pop()!;
      if (popped.tag !== closeTag) {
        throw new Error(`Mismatched XML tag: expected </${popped.tag}>, got </${closeTag}>.`);
      }
      pos = gt + 1;
      continue;
    }

    // Opening or self-closing tag — scan '>' respecting quotes
    let i = lt + 1;
    let inQuote: string | null = null;
    while (i < len) {
      const ch = src[i];
      if (inQuote) {
        if (ch === inQuote) inQuote = null;
      } else if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === '>') {
        break;
      }
      i++;
    }
    if (i >= len) throw new Error('Unterminated XML opening tag.');

    const tagContent = src.slice(lt + 1, i);
    let nameEnd = 0;
    while (
      nameEnd < tagContent.length &&
      !isWhitespace(tagContent.charCodeAt(nameEnd)) &&
      tagContent[nameEnd] !== '/'
    ) {
      nameEnd++;
    }
    const tag = tagContent.slice(0, nameEnd);
    if (!tag) throw new Error('Empty XML tag name.');

    const { attrs, selfClosing } = parseAttributes(tagContent.slice(nameEnd));
    const node: XmlNode = {
      tag,
      localName: getLocalName(tag),
      attrs,
      text: '',
      children: [],
    };

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else if (!root) {
      root = node;
    }

    if (!selfClosing) {
      stack.push(node);
    }
    pos = i + 1;
  }

  if (!root) {
    throw new Error('XML document contains no root element.');
  }
  if (stack.length > 0) {
    throw new Error(`Unclosed XML tag <${stack[stack.length - 1].tag}>.`);
  }
  return root;
}

export function getDirectChildren(node: XmlNode, localName?: string): XmlNode[] {
  if (!localName) return node.children;
  return node.children.filter((c) => c.localName === localName);
}

export function getDirectChild(node: XmlNode, localName: string): XmlNode | undefined {
  return node.children.find((c) => c.localName === localName);
}

export function getInnerText(node: XmlNode | undefined): string {
  if (!node) return '';
  if (node.attrs['xsi:nil'] === 'true') return '';
  if (node.children.length === 0) return node.text;
  let out = node.text;
  for (const child of node.children) {
    out += getInnerText(child);
  }
  return out;
}
