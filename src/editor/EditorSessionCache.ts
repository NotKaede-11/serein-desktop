import type { EditorState } from "@codemirror/state";
interface CachedEditorSession {
  state: EditorState;
  scrollTop: number;
}

export class EditorSessionCache {
  private readonly sessions = new Map<string, CachedEditorSession>();

  get(key: string) {
    return this.sessions.get(key) ?? null;
  }
  content(key: string) {
    return this.sessions.get(key)?.state.doc.toString() ?? null;
  }
  set(key: string, state: EditorState, scrollTop: number) {
    this.sessions.delete(key);
    this.sessions.set(key, { state, scrollTop });
  }
  delete(key: string) {
    this.sessions.delete(key);
  }
  retain(open: string[]) {
    const live = new Set(open);
    for (const key of this.sessions.keys())
      if (!live.has(key)) this.sessions.delete(key);
  }
  clear() {
    this.sessions.clear();
  }
}
