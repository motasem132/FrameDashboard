# Deploy Frame Admin Preview to Vercel

This version is standalone. It does not include database access, user authentication, or connections to the original Frame project. Dashboard tables and metrics are illustrative sample data.

## 1. Import the project

Import the project folder into Vercel. The static frontend is served from the root, and Vercel detects the serverless endpoint at `api/agent.js`.

## 2. Add the AI provider environment variables

In Vercel, open **Project Settings → Environment Variables** and configure one provider.

For Gemini:

```text
LLM_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key
LLM_MODEL=gemini-3.5-flash-lite
```

For Anthropic:

```text
LLM_PROVIDER=anthropic
LLM_API_KEY=your-anthropic-api-key
LLM_MODEL=claude-3-5-sonnet-20241022
```

`LLM_MODEL` is optional. Redeploy the project after adding or changing variables. The API key is read only by the Vercel function; never add it to frontend files or source control.

## 3. Protect the AI endpoint

Enable **Vercel Deployment Protection** for the deployment before using a paid provider key. Keep production access restricted to the intended users. Otherwise, anyone who can reach `/api/agent` may consume the provider quota.

## 4. Configure Discord announcements

In the Discord Developer Portal, create a bot, copy its token, and invite it to your server with permission to view the target channel and send messages. Enable Developer Mode in Discord to copy the channel ID. Add these environment variables in Vercel:

```text
DISCORD_BOT_TOKEN=your-discord-bot-token
DISCORD_CHANNEL_ID=your-announcements-channel-id
DISCORD_ADMIN_KEY=a-long-random-admin-secret
```

Use the channel ID of the channel where announcements should be posted (such as `#general`), not the server ID. Keep the bot token server-side. Configure the admin key on the server, then enter it on the Discord post page or in a Chat review card; it is sent over HTTPS and is not saved in browser storage. The endpoint requires this key and only publishes when the reviewed draft is explicitly approved. If posting fails, its error includes Discord's response code; channel permission overrides can block the bot, and thread channels also need **Send Messages in Threads**. Redeploy after setting the variables.

Request an announcement or poll directly in Chat (for example, `Create an announcement: ...` or `اعمل تصويت عن ...`) or use **Create Discord post** below **New chat**. Review the draft card in the conversation or the Discord post page, edit it or send a revision request in Chat, then approve it there to publish. Polls support 2–10 choices, a 1–768 hour duration (24 hours by default), and optional multiple-choice voting.

## Local development

Use `vercel dev` to run the Vercel function locally with environment variables available to the Vercel CLI. To run the static preview without an AI provider, set `AI_BACKEND` to `"demo"` in `js/config.js` and run:

```powershell
python -m http.server 8000
```
