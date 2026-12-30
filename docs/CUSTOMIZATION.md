# Make Serein your own

Open **Settings → Appearance** with **Ctrl+,** and choose System, Charcoal, Light, Pine, Midnight or Paper. Adjust accent, text, line height, readable width and density. Toggle the ribbon and panels here, then use **Manage saved layouts** to save the arrangement. Daily folder and template settings live under **Editor**. Use `{{date}}` in a template.

![Appearance settings at the minimum desktop window size](screenshots/appearance-small.png)

## Try a snippet

1. In **Appearance → CSS snippets**, choose **Create snippet**. Name it `reading.css`.
2. Paste the rule below and save. A new snippet starts enabled. Use its switch to compare the result, or **Edit** to refine it.
3. On Windows, **Open snippets folder** opens `%APPDATA%\io.serein.desktop\snippets`. Save a UTF-8 `.css` file there and turn it on in Settings. Active files reload about every 1.4 seconds. The Web Demo stores snippets in the current browser origin's local storage. Resetting the demo clears them.

```css
.app-shell {
  --serein-accent: #77cbbb;
  --serein-editor-content-width: 68ch;
  --serein-editor-font-size: 17px;
  --serein-editor-line-height: 1.75;
  --serein-font-editor: Georgia, serif;
}
```

**If controls disappear, press Ctrl+Alt+Shift+S.** Safe Mode pauses all snippets and custom CSS without deleting files. The **Safe mode** button and **Disable all snippets** in Appearance do the same. Switch off or edit the offending file before choosing **Resume snippets**.

## Public CSS properties

Set these on `.app-shell`. Omit a property to inherit the active theme or preference. Use `.app-shell[data-theme="light"]` for light surfaces only.

| Change | Properties |
| --- | --- |
| Canvas and panels | `--serein-app-ground`, `--serein-surface-1`, `--serein-surface-2`, `--serein-surface-3`, `--serein-surface-hover` |
| Text | `--serein-text-primary`, `--serein-text-secondary`, `--serein-text-muted` |
| Borders | `--serein-line`, `--serein-line-soft` |
| Focus and selection | `--serein-accent`, `--serein-accent-strong`, `--serein-accent-surface`, `--serein-selection` |
| Installed font families | `--serein-font-ui`, `--serein-font-editor`, `--serein-font-preview` |
| Text sizes | `--serein-ui-font-size`, `--serein-editor-font-size`, `--serein-preview-font-size` |
| Reading | `--serein-editor-line-height` (unitless), `--serein-editor-content-width` (length) |
| Controls and spacing | `--serein-icon-size`, `--serein-ribbon-width`, `--serein-spacing` |

Use trusted local CSS. Keep files under 100 KB. Serein blocks at-rules including `@import`, CSS escapes and resource functions such as `url()` and `image-set()` before applying snippets. The packaged and static builds restrict network access through Content Security Policy. Use installed fonts and keep a copy of any browser snippet you want to preserve.
