/** On long CVs the model sometimes closes the object after each field: {"person":…}{"summary":…}. Nothing is missing, so the pieces are joined. */

type Fields = Record<string, unknown>;

/** The text of each object at the top level, ignoring braces inside strings. */
function topObjects(text: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === "\\") i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = depth > 0;
    else if (char === "{" && depth++ === 0) start = i;
    else if (char === "}" && depth > 0 && --depth === 0) found.push(text.slice(start, i + 1));
  }
  return depth === 0 ? found : [];
}

/** One object with the fields of all the pieces, or null if any of them is broken or two disagree. */
export function joinPieces(text: string): Fields | null {
  const joined: Fields = {};
  const pieces = topObjects(text);
  try {
    for (const piece of pieces) {
      for (const [key, value] of Object.entries(JSON.parse(piece) as Fields)) {
        const before = joined[key];
        if (before === undefined || JSON.stringify(before) === JSON.stringify(value)) joined[key] = value;
        else if (Array.isArray(before) && Array.isArray(value)) joined[key] = [...before, ...value];
        else return null;
      }
    }
  } catch {
    return null;
  }
  return pieces.length > 0 ? joined : null;
}
