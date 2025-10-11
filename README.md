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

#### 2. Frontend

```sh
cd frontend
npm install
npm start
```
Frontend runs at http://localhost:3000.

## Usage

1. Open the frontend in your browser.
2. Click a mood button to generate a playlist.
3. Click a song to listen on the linked platform.

## Customization

- Add more moods or change playlist logic in the backend.
- Update UI styles in `frontend/src/App.js` and `index.css`.

## License

MIT
