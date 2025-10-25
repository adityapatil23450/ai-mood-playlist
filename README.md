# Mood Playlist Generator

A full-stack web app that generates a music playlist based on your selected mood. Built with React (frontend) and Express (backend).

## Features

- Select from moods like happy, sad, chill, workout, romantic, party, and focus
- Instantly get a curated playlist for your mood
- Responsive, modern UI with Tailwind CSS

## Project Structure

```
backend/
  server.js         # Express backend serving playlists
  package.json
frontend/
  src/              # React app source code
    App.js
    index.js
    index.css
  public/
    index.html
    ...
  package.json
  tailwind.config.js
  postcss.config.js
```

## Getting Started

### Prerequisites

- Node.js (v16+ recommended)
- npm

### Setup

#### 1. Backend

```sh
cd backend
npm install
npm start
```
Backend runs at http://localhost:5000.

#### Environment Variables

Create `backend/.env` (never commit real keys):

```env
# Optional: enables AI-generated playlists via Google Gemini
GOOGLE_API_KEY=your_gemini_api_key_here

# Optional toggles/tuning
AI_ENABLED=true
AI_CACHE_TTL_MS=600000
AI_COOLDOWN_MS=60000

# Optional: change backend port
PORT=5000
```

Notes:
- If `GOOGLE_API_KEY` is not set, the backend auto-falls back to a non-AI generator (iTunes API) and then to built-in playlists.
- `AI_ENABLED=false` forces non-AI mode even if a key is provided.

#### 2. Frontend

```sh
cd frontend
npm install
npm start
```
Frontend runs at http://localhost:3000.

The CRA dev server proxies API calls to the backend at `http://localhost:5000` (see `frontend/package.json` `proxy`).

## Usage

1. Open the frontend in your browser.
2. Click a mood button to generate a playlist.
3. Click a song to listen on the linked platform.

## API

- **GET** `/playlist-ai?prompt=<mood>`
  - Query: `prompt` string, e.g. `happy`, `sad`, `chill`, `workout`, `romantic`, `party`, `focus`, or any custom mood.
  - Returns: `{ mood, songs: [{ title, link }], aiGenerated }`
  - Example:
    ```sh
    curl "http://localhost:5000/playlist-ai?prompt=chill"
    ```
- **GET** `/health`
  - Returns basic status, whether AI is enabled, cooldown status, and cache TTL.
  - Example:
    ```sh
    curl "http://localhost:5000/health"
    ```

## Customization

- Add more moods or change playlist logic in the backend.
- Update UI styles in `frontend/src/App.js` and `index.css`.

## Development Notes

- **Ports**: Backend uses `PORT` (default 5000). Frontend runs at 3000 and proxies API to 5000 in dev.
- **AI Fallbacks**: Order is AI (Gemini) → non-AI (iTunes) → predefined playlists.
- **Caching**: AI responses are cached in-memory per mood for `AI_CACHE_TTL_MS` (default 10 min).
- **Rate limiting**: On AI 429 responses, calls are paused for `AI_COOLDOWN_MS` (default 60s).

## License

MIT
