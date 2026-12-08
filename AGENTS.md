<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- The FTV1 game lives as static files in public/ftv and is shown full-screen by src/routes/index.tsx in an iframe; why: imported as a finished static build.
- The Colyseus multiplayer server lives in server/ (own package.json, deployed to Render via render.yaml); why: must run independently of the static game.
- server/src/sim/rules.ts loads public/ftv/js/game-rules.js directly instead of copying it; why: one source of truth for rules.
- Server sim ports index.html logic function by function with a comment naming the original; why: keep behaviour identical.

- Network validation uses real Colyseus clients; deterministic fixtures may position the ball/athletes and advance the unchanged room clock, but must not inject inputs, scores or winners, so command processing and full-match outcomes remain verifiable.
