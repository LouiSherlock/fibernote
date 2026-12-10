const CODE_SEGMENT = /(```[\s\S]*?```|`[^`\n]*`)/g;

function normalizeExpression(expression: string) {
  return expression.trim().replace(/\\_/g, "_");
}

function replaceMathInText(text: string) {
  return text
    .replace(/\\+\[([\s\S]*?)\\+\]/g, (_match, expression: string) => {
      const value = normalizeExpression(expression);
      return value ? `\n$$\n${value}\n$$\n` : _match;
    })
    .replace(/\\+\(([\s\S]*?)\\+\)/g, (_match, expression: string) => {
      const value = normalizeExpression(expression);
      return value ? `$${value}$` : _match;
    });
}

/**
 * Converts the common LaTeX delimiters AI tools and Markdown exports emit
 * (`\[...\]`, `\(...\)`, including their double-escaped forms) into the
 * `$$...$$` / `$...$` syntax Astryx Markdown parses. Fenced and inline code
 * are left untouched.
 */
export function normalizeMathDelimiters(content: string) {
  let result = "";
  let lastIndex = 0;

  for (const match of content.matchAll(CODE_SEGMENT)) {
    const index = match.index ?? 0;
    result += replaceMathInText(content.slice(lastIndex, index));
    result += match[0];
    lastIndex = index + match[0].length;
  }

  result += replaceMathInText(content.slice(lastIndex));
  return result;
}
