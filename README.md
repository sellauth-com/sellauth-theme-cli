# SellAuth Theme CLI

The official command-line tool for building [SellAuth](https://sellauth.com) storefront themes on your computer. Create a theme, edit it in your own editor with live preview, and sync it back to your shop.

- [Theme CLI documentation](https://docs.sellauth.com/developers/theme-cli)
- [Theme quickstart](https://docs.sellauth.com/developers/theme-quickstart)
- [Source code of the free official themes](https://github.com/sellauth-com/sellauth-themes)

## Requirements

- Node.js 22.12 or newer
- A SellAuth account
- A SellAuth API key with the **Theme** permissions (Read and Edit) or full access

Your API key is in the dashboard under **Account > [API Access](https://dash.sellauth.com/api)**. If you don't see one, click **Regenerate**.

## Quick start

```bash
npm install -g sellauth-theme-cli

sellauth-theme login
sellauth-theme create --name "My theme"
sellauth-theme pull --theme <themeId>
sellauth-theme watch --theme <themeId>
```

`create` prints the theme ID. `pull` saves the files to `./themes/<themeId>`, and `watch` prints a preview URL that reloads as you edit. When you are happy with the result, make the theme live:

```bash
sellauth-theme apply --theme <themeId>
```

## Commands

| Command | What it does |
| --- | --- |
| `login` | Save your API key on this computer |
| `list-ids` | List your shops and themes with their IDs |
| `create` | Create a theme on SellAuth from an official theme |
| `pull` | Download a theme to `./themes/<themeId>` |
| `watch` | Preview a theme and sync every change as you save |
| `push` | Upload your local theme in one go |
| `apply` | Make a theme live on your shop |
| `help` | Show all commands |

If your account has more than one shop, add `--shop <shopId>` to `create`, `pull`, `watch`, `push` and `apply`.

### create

```bash
sellauth-theme create --name "My theme" [--template <id>]
```

| Template | Theme | Notes |
| --- | --- | --- |
| `canvas` | Canvas | The default and the most current. Recommended. |
| `main` | Alpha | General purpose theme |
| `blue` | Blue | General purpose theme |
| `pro` | Pro | Built on Bootstrap. The others use Tailwind. |
| `empty` | None | A blank theme with no files |

The [premium themes](https://docs.sellauth.com/guides/premium-themes) Marble, Glow and Glitch can't be used as a template. Import one in the dashboard first, then `pull` your copy.

### pull

```bash
sellauth-theme pull --theme <themeId>
```

Besides the theme, `pull` saves `AGENTS.md` and `CLAUDE.md` in the folder you run it in. They are the [guide for AI assistants](#using-an-ai-assistant), downloaded from [sellauth-themes](https://github.com/sellauth-com/sellauth-themes). A folder that already has an `AGENTS.md` is left alone, and neither file is ever uploaded to SellAuth.

### watch

```bash
sellauth-theme watch --theme <themeId>
```

| Option | Description |
| --- | --- |
| `--dir <directory>` | Folder that holds your themes (default: `themes`) |
| `--template <name>` | Page to preview, such as `product` (default: `shop`) |

Files you add, change or delete while `watch` is running are added, changed or deleted on SellAuth too.

To reload the preview, `watch` adds a small script to `layouts/master.njk`. It only runs in the preview, never on your live shop.

### push

```bash
sellauth-theme push --theme <themeId>
```

| Option | Description |
| --- | --- |
| `--dry-run` | Show what would be uploaded and deleted without changing SellAuth |
| `--yes` | Delete files from SellAuth without asking |

`push` overwrites the files on SellAuth with your local ones, so `pull` first if your copy might be out of date. It asks before deleting files that exist on SellAuth but not in your local folder. When it can't ask, such as in a script, it keeps them unless you pass `--yes`.

## Tailwind CSS

If a theme has a `tailwind.config.js`, `watch` and `push` build `assets/style.css` into `assets/built.css` for you. You don't need to install Tailwind.

If your config uses Tailwind plugins, install them in the folder that contains `themes/`.

## What gets synced

- Files in the theme root and directly inside `templates/`, `layouts/`, `components/`, `snippets/`, `assets/` and `locales/`. Subfolders such as `assets/img/` are skipped.
- Text files, and images, fonts and other media in the [accepted file types](https://docs.sellauth.com/developers/theme-assets#upload-rules).
- Hidden files such as `.git` and `.DS_Store` are ignored.

## Using an AI assistant

Assistants that can run commands, such as Claude Code, Codex or Cursor, can use this CLI to build and edit themes. [Build a theme with AI](https://docs.sellauth.com/developers/theme-ai) walks through the setup.

1. Run `sellauth-theme login` yourself. Never paste your API key into the chat.
2. Have the assistant work on a new theme, or clone your live theme in the dashboard and give it the clone's theme ID, so your shop doesn't change while it works.
3. Open the assistant in the folder that contains `themes/`. `pull` saves [AGENTS.md](https://github.com/sellauth-com/sellauth-themes/blob/main/AGENTS.md) there, which tells the assistant how themes work, how to use this CLI and which mistakes to avoid.
4. Point it at [sellauth-themes](https://github.com/sellauth-com/sellauth-themes) for complete example themes, and at the [documentation](https://docs.sellauth.com/llms.txt) in a format made for AI.

Commands exit with a non-zero code when they fail.

## Development

```bash
npm install
npm test
npm start -- <command>
```

Found a bug? [Open an issue](https://github.com/sellauth-com/sellauth-theme-cli/issues).

## License

[MIT](LICENSE). Themes have their own licenses.
