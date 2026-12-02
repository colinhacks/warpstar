/** A repo the search endpoint suggests for the field. */
export type Suggestion = { fullName: string; stars: number };

/** The token being typed: the text after the last space or comma, and where it starts. */
export const lastToken = (value: string) => {
  const start = value.search(/[^\s,]*$/);
  return { start, text: value.slice(start) };
};

const looksLikeLink = (token: string) => /^(?:https?:|www\.)|github\.com|:\/\//i.test(token);

/** What to search for as `value` is typed, or null when the last token is too short or a link. */
export const suggestionQuery = (value: string) => {
  const { text } = lastToken(value);
  return text.length >= 2 && !looksLikeLink(text) ? text : null;
};

/** `value` with its last token replaced by a picked repo. */
export const withSuggestion = (value: string, fullName: string) =>
  value.slice(0, lastToken(value).start) + fullName;

/** The repos in a search response, keeping only well-formed entries. */
export const parseSuggestions = (body: unknown): Suggestion[] => {
  const repos = (body as { repos?: unknown } | null)?.repos;
  if (!Array.isArray(repos)) {
    return [];
  }
  return repos.filter(
    (repo): repo is Suggestion =>
      typeof repo?.fullName === "string" && typeof repo?.stars === "number",
  );
};

/** Repos matching `query`, most relevant first; [] when the search fails. */
export const fetchSuggestions = async (query: string, signal: AbortSignal) => {
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal });
  return response.ok ? parseSuggestions(await response.json()) : [];
};
