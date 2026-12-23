import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

const mathParser = unified().use(remarkParse).use(remarkMath);

const TEXT_COMMAND_PATTERN =
  /\\(?:text|textbf|textit|textrm|textsf|texttt|mathrm|operatorname)\s*\{[^{}]*\}/g;

type MarkdownNode = {
  type: string;
  position?: {
    start: { offset?: number };
    end: { offset?: number };
  };
  children?: MarkdownNode[];
};

function collectProtectedRanges(content: string): Array<[number, number]> {
  const tree = mathParser.parse(content) as unknown as MarkdownNode;
  const ranges: Array<[number, number]> = [];

  function visit(node: MarkdownNode) {
    if (
      node.type === "code" ||
      node.type === "inlineCode" ||
      node.type === "math" ||
      node.type === "inlineMath"
    ) {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (typeof start === "number" && typeof end === "number" && end >= start) {
        ranges.push([start, end]);
      }
      return;
    }
    if (node.children) {
      for (const child of node.children) visit(child);
    }
  }

  visit(tree);
  ranges.sort((a, b) => a[0] - b[0]);
  return ranges;
}

function normalizeExpression(expression: string) {
  // Keep escaped underscores inside text commands (\text{snake\_case}) where
  // replacing \_ with _ would be invalid LaTeX; only normalize bare subscripts.
  const preservedBlocks: string[] = [];
  const placeholderExpression = expression.replace(
    TEXT_COMMAND_PATTERN,
    (block) => {
      preservedBlocks.push(block);
      return `\u0000${preservedBlocks.length - 1}\u0000`;
    },
  );

  const normalized = placeholderExpression.trim().replace(/\\_/g, "_");
  return normalized.replace(
    /\u0000(\d+)\u0000/g,
    (_match, index: string) => preservedBlocks[Number(index)] ?? "",
  );
}

function replaceMathInText(text: string) {
  return text
    .replace(/\\+\[([\s\S]*?)\\+\]/g, (match, expression: string) => {
      const value = normalizeExpression(expression);
      return value ? `\n$$\n${value}\n$$\n` : match;
    })
    .replace(
      /\\+\(([\s\S]*?)\\+\)/g,
      (match, expression: string, offset: number, fullText: string) => {
        const value = normalizeExpression(expression);
        if (!value) return match;
        const rest = fullText.slice(offset + match.length);
        // Avoid gluing two inline formulas into "$a$$b$" (parsed as one formula).
        const needsSpace = rest.startsWith("$") || /^\\+\(/.test(rest);
        return `$${value}$${needsSpace ? " " : ""}`;
      },
    );
}

/**
 * Converts the common LaTeX delimiters AI tools and Markdown exports emit
 * (`\[...\]`, `\(...\)`, including their double-escaped forms) into the
 * `$$...$$` / `$...$` syntax Astryx Markdown parses. Code blocks, inline code,
 * and existing `$...$` / `$$...$$` math are left untouched.
 */
export function normalizeMathDelimiters(content: string) {
  if (!content.includes("\\")) return content;

  const ranges = collectProtectedRanges(content);
  let result = "";
  let cursor = 0;

  for (const [start, end] of ranges) {
    if (start < cursor) continue;
    result += replaceMathInText(content.slice(cursor, start));
    result += content.slice(start, end);
    cursor = end;
  }

  result += replaceMathInText(content.slice(cursor));
  return result;
}
