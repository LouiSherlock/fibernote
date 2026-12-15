import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  type ParagraphChild,
} from "docx";
import type {
  AlignType,
  Content,
  List as MarkdownList,
  PhrasingContent,
  Root,
} from "mdast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import {
  createBlockMathParagraph,
  createInlineMathRun,
} from "@/lib/docx-math";
import { normalizeMathDelimiters } from "@/lib/normalize-math";

type DocxBlock = Paragraph | Table;

interface InlineMathNode {
  type: "inlineMath";
  value: string;
}

interface MathNode {
  type: "math";
  value: string;
}

type RenderPhrasing = PhrasingContent | InlineMathNode;
type RenderContent = Content | MathNode;

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
  color?: string;
}

interface RenderState {
  nextOrderedInstance: number;
}

const HEADING_LEVELS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
] as const;

const TABLE_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: "BFBFBF",
} as const;

function parseMarkdown(markdown: string) {
  return unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .parse(normalizeMathDelimiters(markdown)) as Root;
}

function textRunOptions(text: string, style: RunStyle) {
  return {
    text,
    ...(style.bold ? { bold: true } : {}),
    ...(style.italics ? { italics: true } : {}),
    ...(style.strike ? { strike: true } : {}),
    ...(style.underline
      ? { underline: { type: UnderlineType.SINGLE } }
      : {}),
    ...(style.color ? { color: style.color } : {}),
  };
}

function codeRun(text: string, style: RunStyle = {}) {
  return new TextRun({
    ...textRunOptions(text, style),
    font: "Consolas",
    size: 20,
    color: style.color ?? "B42318",
    shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
  });
}

function mathFallbackRun(latex: string, display: boolean) {
  return new TextRun({
    text: display ? `$$${latex}$$` : `$${latex}$`,
    font: "Consolas",
    color: "B42318",
  });
}

async function renderInline(
  nodes: readonly RenderPhrasing[],
  style: RunStyle = {},
): Promise<ParagraphChild[]> {
  const children: ParagraphChild[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
      case "html": {
        const text =
          node.type === "html"
            ? node.value.replace(/<[^>]+>/g, "")
            : node.value.replace(/\r?\n/g, " ");
        if (!text) break;
        children.push(new TextRun(textRunOptions(text, style)));
        break;
      }
      case "strong":
        children.push(
          ...(await renderInline(node.children, { ...style, bold: true })),
        );
        break;
      case "emphasis":
        children.push(
          ...(await renderInline(node.children, { ...style, italics: true })),
        );
        break;
      case "delete":
        children.push(
          ...(await renderInline(node.children, { ...style, strike: true })),
        );
        break;
      case "inlineCode":
        children.push(codeRun(node.value, style));
        break;
      case "inlineMath": {
        const latex = node.value.trim();
        if (!latex) break;
        try {
          children.push(await createInlineMathRun(latex));
        } catch {
          children.push(mathFallbackRun(latex, false));
        }
        break;
      }
      case "break":
        children.push(new TextRun({ break: 1 }));
        break;
      case "link": {
        const linkChildren = await renderInline(node.children, {
          ...style,
          color: "0563C1",
          underline: true,
        });
        children.push(
          new ExternalHyperlink({
            link: node.url,
            children:
              linkChildren.length > 0 ? linkChildren : [new TextRun(node.url)],
          }),
        );
        break;
      }
      case "image":
        // Images are intentionally skipped in the Word export.
        break;
      case "footnoteReference":
        children.push(
          new TextRun(
            textRunOptions(`[^${node.label ?? node.identifier}]`, style),
          ),
        );
        break;
      default:
        if ("children" in node && Array.isArray(node.children)) {
          children.push(
            ...(await renderInline(
              node.children as RenderPhrasing[],
              style,
            )),
          );
        } else if ("value" in node && typeof node.value === "string") {
          children.push(new TextRun(textRunOptions(node.value, style)));
        }
    }
  }

  return children;
}

function alignmentFor(value: AlignType | undefined) {
  if (value === "center") return AlignmentType.CENTER;
  if (value === "right") return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function quoteBlock(block: DocxBlock): DocxBlock {
  if (!(block instanceof Paragraph)) return block;
  const current = block.options;
  const currentLeft =
    typeof current.indent?.left === "number" ? current.indent.left : 0;
  const left = currentLeft + 360;
  return new Paragraph({
    ...current,
    indent: { ...(current.indent ?? {}), left },
    border: {
      ...(current.border ?? {}),
      left: {
        style: BorderStyle.SINGLE,
        size: 12,
        color: "BFBFBF",
        space: 8,
      },
    },
  });
}

function renderCodeBlock(value: string): DocxBlock[] {
  const lines = value.split(/\r?\n/);
  return lines.map(
    (line, index) =>
      new Paragraph({
        children: [
          new TextRun({
            text: line || " ",
            font: "Consolas",
            size: 20,
            color: "1F2328",
          }),
        ],
        shading: {
          type: ShadingType.CLEAR,
          fill: "F6F8FA",
          color: "auto",
        },
        spacing: {
          before: index === 0 ? 120 : 0,
          after: index === lines.length - 1 ? 120 : 0,
          line: 240,
        },
        indent: { left: 240, right: 240 },
      }),
  );
}

async function renderList(
  node: MarkdownList,
  state: RenderState,
  depth: number,
  inheritedOrderedInstance?: number,
): Promise<DocxBlock[]> {
  const result: DocxBlock[] = [];
  const level = Math.min(depth, 8);
  const orderedInstance = node.ordered
    ? (inheritedOrderedInstance ?? state.nextOrderedInstance++)
    : undefined;

  for (const item of node.children) {
    const checkbox =
      item.checked === true ? "☑ " : item.checked === false ? "☐ " : "";
    const itemBlocks = item.children;
    const first = itemBlocks[0];
    const listProps = node.ordered
      ? {
          numbering: {
            reference: "ordered-list",
            level,
            instance: orderedInstance,
          },
        }
      : { bullet: { level } };

    if (first?.type === "paragraph") {
      const children = await renderInline(first.children);
      if (checkbox) children.unshift(new TextRun(checkbox));
      result.push(
        new Paragraph({
          children,
          ...listProps,
          spacing: { after: 80 },
        }),
      );
    } else {
      if (checkbox || !first) {
        result.push(
          new Paragraph({
            children: [new TextRun(checkbox.trim())],
            ...listProps,
            spacing: { after: 80 },
          }),
        );
      }
    }

    for (const child of itemBlocks) {
      if (
        child.type === "paragraph" &&
        first?.type === "paragraph" &&
        child === first
      ) {
        continue;
      }
      if (child.type === "list") {
        result.push(
          ...(await renderList(
            child,
            state,
            depth + 1,
            orderedInstance,
          )),
        );
      } else {
        result.push(...(await renderBlocks([child], state)));
      }
    }
  }

  return result;
}

async function renderTable(
  node: Extract<Content, { type: "table" }>,
): Promise<Table> {
  const rows: TableRow[] = [];

  for (let rowIndex = 0; rowIndex < node.children.length; rowIndex++) {
    const row = node.children[rowIndex];
    const isHeader = rowIndex === 0;
    const cells: TableCell[] = [];

    for (let cellIndex = 0; cellIndex < row.children.length; cellIndex++) {
      const cell = row.children[cellIndex];
      const runs = await renderInline(cell.children, isHeader ? { bold: true } : {});
      cells.push(
        new TableCell({
          children: [
            new Paragraph({
              children: runs.length > 0 ? runs : [new TextRun("")],
              alignment: alignmentFor(node.align?.[cellIndex]),
              spacing: { before: 40, after: 40 },
            }),
          ],
          shading: isHeader
            ? { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" }
            : undefined,
        }),
      );
    }

    rows.push(
      new TableRow({
        children: cells,
        tableHeader: isHeader,
      }),
    );
  }

  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: {
      top: TABLE_BORDER,
      bottom: TABLE_BORDER,
      left: TABLE_BORDER,
      right: TABLE_BORDER,
      insideHorizontal: TABLE_BORDER,
      insideVertical: TABLE_BORDER,
    },
  });
}

async function renderBlocks(
  nodes: readonly RenderContent[],
  state: RenderState,
): Promise<DocxBlock[]> {
  const result: DocxBlock[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "heading": {
        const depth = Math.min(Math.max(node.depth, 1), 6);
        result.push(
          new Paragraph({
            heading: HEADING_LEVELS[depth - 1],
            children: await renderInline(node.children),
          }),
        );
        break;
      }
      case "paragraph": {
        const children = await renderInline(node.children);
        result.push(
          new Paragraph({
            children: children.length > 0 ? children : [new TextRun("")],
            spacing: { after: 160 },
          }),
        );
        break;
      }
      case "blockquote": {
        const quoted = await renderBlocks(node.children, state);
        result.push(...quoted.map(quoteBlock));
        break;
      }
      case "list":
        result.push(...(await renderList(node, state, 0)));
        break;
      case "math": {
        const latex = node.value.trim();
        if (!latex) break;
        try {
          result.push(await createBlockMathParagraph(latex));
        } catch {
          result.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 160, after: 160 },
              children: [mathFallbackRun(latex, true)],
            }),
          );
        }
        break;
      }
      case "code":
        result.push(...renderCodeBlock(node.value));
        break;
      case "thematicBreak":
        result.push(
          new Paragraph({
            border: {
              bottom: {
                style: BorderStyle.SINGLE,
                size: 6,
                color: "CCCCCC",
                space: 1,
              },
            },
            spacing: { before: 160, after: 160 },
          }),
        );
        break;
      case "table":
        result.push(await renderTable(node));
        break;
      case "html": {
        const text = node.value.replace(/<[^>]+>/g, "").trim();
        if (text) {
          result.push(
            new Paragraph({
              children: [new TextRun(text)],
              spacing: { after: 160 },
            }),
          );
        }
        break;
      }
      default:
        break;
    }
  }

  return result;
}

/**
 * Converts Markdown to a .docx buffer on the server. Runs through remark's
 * mdast AST so every export shares one Markdown interpretation. Math is
 * rasterized through MathJax + sharp and embedded as PNG images.
 */
export async function markdownToDocx(markdown: string) {
  const tree = parseMarkdown(markdown);
  const children = await renderBlocks(
    tree.children as RenderContent[],
    { nextOrderedInstance: 1 },
  );

  const document = new Document({
    creator: "云笺 · Fibernote",
    numbering: {
      config: [
        {
          reference: "ordered-list",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: {
              paragraph: {
                indent: { left: 720 + level * 360, hanging: 360 },
              },
            },
          })),
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: {
            font: "Microsoft YaHei",
            size: 22,
          },
          paragraph: {
            spacing: {
              line: 360,
              after: 120,
            },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,
              bottom: 1440,
              left: 1440,
              right: 1440,
            },
          },
        },
        children:
          children.length > 0
            ? children
            : [new Paragraph({ children: [new TextRun("")] })],
      },
    ],
  });

  return Packer.toBuffer(document);
}
