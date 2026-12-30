export function cx(...names: Array<string | false | undefined>) {
  return names.filter(Boolean).join(" ");
}
export function formatBytes(bytes: number) {
  return bytes < 1024
    ? String(bytes) + " B"
    : (bytes / 1024).toFixed(1) + " KB";
}
export function formatTimestamp(value: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}
