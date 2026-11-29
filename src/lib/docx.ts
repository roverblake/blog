import "server-only";
import { strToU8, zipSync } from "fflate";

/**
 * A small Word (.docx) writer for papers: title, headings, paragraphs with
 * bold/italic/underline, block quotes, lists, and a bibliography with hanging
 * indents. Times New Roman 12pt, double-spaced.
 */

type Mark = { type: string };
type Inline = { type: string; text?: string; marks?: Mark[] };
type Block = { type: string; attrs?: Record<string, unknown>; content?: (Block | Inline)[] };
export type Run = { text: string; italic?: boolean; bold?: boolean; underline?: boolean };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function run(r: Run): string {
  const props = `${r.bold ? "<w:b/>" : ""}${r.italic ? "<w:i/>" : ""}${r.underline ? '<w:u w:val="single"/>' : ""}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
}

function inlines(nodes: (Block | Inline)[] | undefined): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return "<w:r><w:br/></w:r>";
      const i = n as Inline;
      if (i.type !== "text" || !i.text) return "";
      const m = new Set((i.marks ?? []).map((x) => x.type));
      return run({ text: i.text, bold: m.has("bold"), italic: m.has("italic"), underline: m.has("underline") });
    })
    .join("");
}

function para(body: string, style?: string, extra = ""): string {
  const pPr = style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${extra}</w:pPr>` : "";
  return `<w:p>${pPr}${body}</w:p>`;
}

function blocks(nodes: Block[], ctx: { quote?: boolean; list?: { ordered: boolean; n: number; depth: number } } = {}): string {
  let out = "";
  for (const b of nodes) {
    switch (b.type) {
      case "paragraph":
        // Direct formatting as well as styles, so every word processor shows it the same.
        out += ctx.quote
          ? para(inlines(b.content), "Quote", QUOTE_PPR)
          : para(inlines(b.content), undefined, BODY_PPR);
        break;
      case "heading":
        out += para(inlines(b.content), (b.attrs?.level as number) === 3 ? "Heading2" : "Heading1");
        break;
      case "blockquote":
      case "pullQuote":
        out += blocks((b.content ?? []) as Block[], { quote: true });
        break;
      case "bulletList":
      case "orderedList": {
        let n = 0;
        for (const li of (b.content ?? []) as Block[]) {
          n++;
          const kids = (li.content ?? []) as Block[];
          const [first, ...rest] = kids;
          const label = b.type === "orderedList" ? `${n}.` : "•";
          const depth = (ctx.list?.depth ?? 0) + 1;
          const ind = `<w:ind w:left="${360 * depth + 360}" w:hanging="360"/>`;
          if (first) out += para(run({ text: `${label}\t` }) + inlines(first.content), "ListPara", `<w:spacing w:after="0" w:line="480" w:lineRule="auto"/>${ind}`);
          if (rest.length) out += blocks(rest, { ...ctx, list: { ordered: b.type === "orderedList", n, depth } });
        }
        break;
      }
      case "horizontalRule":
        out += para(run({ text: "*  *  *" }), undefined, '<w:jc w:val="center"/>');
        break;
      default:
        break;
    }
  }
  return out;
}

const BODY_PPR = '<w:spacing w:after="0" w:line="480" w:lineRule="auto"/><w:ind w:firstLine="720"/>';
const QUOTE_PPR = '<w:spacing w:after="240" w:line="240" w:lineRule="auto"/><w:ind w:left="720" w:right="720" w:firstLine="0"/>';
const BIB_PPR = '<w:spacing w:after="240" w:line="240" w:lineRule="auto"/><w:ind w:left="720" w:hanging="720"/>';

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="480" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:ind w:firstLine="720"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:after="240"/></w:pPr><w:rPr><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="240"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:ind w:firstLine="0"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto" w:after="240"/><w:ind w:left="720" w:firstLine="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="ListPara"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="Bibliography"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto" w:after="240"/><w:ind w:left="720" w:hanging="720" w:firstLine="0"/></w:pPr></w:style>
</w:styles>`;

export function buildDocx(opts: { title: string; author?: string; doc: { content?: Block[] }; bibliography: Run[][] }): Uint8Array {
  let body = para(run({ text: opts.title }), "Title");
  if (opts.author) body += para(run({ text: opts.author }), "Title");
  body += blocks(opts.doc.content ?? []);
  if (opts.bibliography.length) {
    body += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
    body += para(run({ text: "Bibliography" }), "Heading1");
    for (const entry of opts.bibliography) body += para(entry.map(run).join(""), "Bibliography", BIB_PPR);
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "word/document.xml": strToU8(document),
    "word/styles.xml": strToU8(STYLES),
  });
}
