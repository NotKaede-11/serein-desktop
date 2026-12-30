import type { Knowledge, NoteEntry } from "./platform/vault";

export const title = (path: string) =>
  path.split("/").at(-1)!.replace(/\.md$/i, "");
export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export function linkIndex(notes: NoteEntry[]) {
  const paths = new Map<string, string>(),
    names = new Map<string, string | null>();
  for (const { relativePath: path } of notes) {
    const key = title(path).toLowerCase();
    paths.set(path.toLowerCase().replace(/\.md$/, ""), path);
    names.set(key, names.has(key) ? null : path);
  }
  return (raw: string, from = "") => {
    const key = raw.split(/[|#]/)[0].trim().replace(/\.md$/i, "").toLowerCase();
    const local = from.slice(0, from.lastIndexOf("/") + 1).toLowerCase() + key;
    return paths.get(local) ?? paths.get(key) ?? names.get(key);
  };
}
export function connections(
  data: Knowledge,
  resolve: ReturnType<typeof linkIndex>,
) {
  return Object.entries(data).flatMap(([from, meta]) =>
    meta.links.map((label) => ({ from, label, to: resolve(label, from) })),
  );
}
export function safePath(path: string) {
  return (
    path
      .split(/[\\/]/)
      .every(
        (s) =>
          s && !s.startsWith(".") && !/[<>:"|?*]/.test(s) && !/[. ]$/.test(s),
      ) && !path.includes("\\")
  );
}
