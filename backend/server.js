import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import { GoogleGenerativeAI } from "@google/generative-ai"
import nodeFetch from "node-fetch"

// Load environment variables
dotenv.config()

const app = express()
app.use(cors())
app.use(express.json())

// Initialize Gemini
const genAI = process.env.GOOGLE_API_KEY
  ? new GoogleGenerativeAI(process.env.GOOGLE_API_KEY)
  : null

// Optional AI control and tuning
const AI_ENABLED = process.env.AI_ENABLED ? process.env.AI_ENABLED === 'true' : true
const CACHE_TTL_MS = Number(process.env.AI_CACHE_TTL_MS || 10 * 60 * 1000) // 10 minutes default
const AI_COOLDOWN_MS = Number(process.env.AI_COOLDOWN_MS || 60 * 1000) // 1 minute after 429
let aiCooldownUntil = 0

// Simple in-memory cache of AI results per mood
// Map<moodLower, { ts: number, songs: Array }>
const aiCache = new Map()

// Fallback playlists in case AI fails
const fallbackPlaylists = {
  happy:[
    {title:"Happy – Pharrell Williams",link:"https://www.youtube.com/watch?v=ZbZSe6N_BXs"},
    {title:"Best Day Of My Life – American Authors",link:"https://www.youtube.com/watch?v=Y66j_BUCBMY"},
    {title:"Can’t Stop The Feeling! – Justin Timberlake",link:"https://www.youtube.com/watch?v=ru0K8uYEZWw"}
  ],
  sad:[
    {title:"Someone Like You – Adele",link:"https://www.youtube.com/watch?v=hLQl3WQQoQ0"},
    {title:"Fix You – Coldplay",link:"https://www.youtube.com/watch?v=k4V3Mo61fJM"},
    {title:"Let Her Go – Passenger",link:"https://www.youtube.com/watch?v=RBumgq5yVrA"}
  ],
  chill:[
    {title:"Lofi Hip Hop Beats",link:"https://www.youtube.com/watch?v=jfKfPfyJRdk"},
    {title:"Weightless – Marconi Union",link:"https://www.youtube.com/watch?v=UfcAVejslrU"},
    {title:"Chillhop Essentials",link:"https://www.youtube.com/watch?v=Dx5qFachd3A"}
  ],
  workout:[
    {title:"Eye of the Tiger – Survivor",link:"https://www.youtube.com/watch?v=btPJPFnesV4"},
    {title:"Stronger – Kanye West",link:"https://www.youtube.com/watch?v=PsO6ZnUZI0g"},
    {title:"Till I Collapse – Eminem",link:"https://www.youtube.com/watch?v=ytQ5CYE1VZw"}
  ],
  romantic:[
    {title:"Perfect – Ed Sheeran",link:"https://www.youtube.com/watch?v=2Vv-BfVoq4g"},
    {title:"All of Me – John Legend",link:"https://www.youtube.com/watch?v=450p7goxZqg"},
    {title:"Thinking Out Loud – Ed Sheeran",link:"https://www.youtube.com/watch?v=lp-EO5I60KA"}
  ],
  party:[
    {title:"Uptown Funk – Mark Ronson ft. Bruno Mars",link:"https://www.youtube.com/watch?v=OPf0YbXqDm0"},
    {title:"Despacito – Luis Fonsi ft. Daddy Yankee",link:"https://www.youtube.com/watch?v=kJQP7kiw5Fk"},
    {title:"Don’t Stop the Music – Rihanna",link:"https://www.youtube.com/watch?v=yd8jh9QYfEs"}
  ],
  focus:[
    {title:"Beethoven – Moonlight Sonata",link:"https://www.youtube.com/watch?v=4Tr0otuiQuU"},
    {title:"Bach – Cello Suite No.1",link:"https://www.youtube.com/watch?v=mGQLXRTl3Z0"},
    {title:"Mozart – Piano Concerto No.21",link:"https://www.youtube.com/watch?v=df-eLzao63I"}
  ]
}
// Function to generate YouTube search URL
function generateYouTubeLink(songTitle, artist) {
  const searchQuery = encodeURIComponent(`${songTitle} ${artist}`)
  return `https://www.youtube.com/results?search_query=${searchQuery}`
}

// Non-AI generator using iTunes Search API (no key required)
async function generateNonAIPlaylist(mood) {
  try {
    const _fetch = typeof fetch === 'function' ? fetch : nodeFetch
    const term = encodeURIComponent(`${mood} music`)
    const url = `https://itunes.apple.com/search?term=${term}&entity=song&limit=12`
    const res = await _fetch(url, { headers: { 'Accept': 'application/json' } })
    if (!res.ok) throw new Error(`iTunes API ${res.status}`)
    const data = await res.json()
    const results = Array.isArray(data.results) ? data.results : []
    const songs = []
    for (const it of results) {
      const title = (it.trackName || '').trim()
      const artist = (it.artistName || '').trim()
      if (!title) continue
      songs.push({
        title: artist ? `${title} – ${artist}` : title,
        link: generateYouTubeLink(title, artist)
      })
      if (songs.length >= 10) break
    }
    return songs.length ? songs : null
  } catch (e) {
    console.warn('Non-AI generator failed:', e?.message || e)
    return null
  }
}

// Function to generate AI-powered playlist via Gemini
async function generateAIPlaylist(mood) {
  try {
    if (!genAI) return null

    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" })
    const prompt = `Generate a playlist of 8-10 songs that perfectly match the mood: "${mood}".
For each song, provide the title and artist in the format "Title – Artist".
Focus on popular, well-known songs that are easily found on music platforms.
Return only the song list, one song per line, no additional text or numbering.`

    const result = await model.generateContent(prompt)
    const response = result.response.text().trim()
    // Split lines, strip bullets/numbering, and accept common separators
    const rawLines = response.split('\n')
      .map(l => l.trim())
      .filter(l => !!l && !/^```/.test(l))
      .map(l => l.replace(/^([\-\*•]\s+|\d+\.|\d+\)\s+)/, '').trim())

    const songs = []
    for (const line of rawLines) {
      // Try separators: en dash, em dash, hyphen
      let title = ''
      let artist = ''
      const dashSplit = line.split(/\s*[\u2013\u2014\-]\s+/) // – or — or -
      if (dashSplit.length >= 2) {
        title = dashSplit[0].trim()
        artist = dashSplit.slice(1).join(' - ').trim()
      } else if (/\s+by\s+/i.test(line)) {
        const bySplit = line.split(/\s+by\s+/i)
        if (bySplit.length >= 2) {
          title = bySplit[0].trim()
          artist = bySplit.slice(1).join(' by ').trim()
        }
      } else {
        // As a last resort, treat the whole line as title
        title = line.trim()
        artist = ''
      }

      // Clean parentheses-only annotations from title end
      title = title.replace(/\s*\((feat\.|ft\.|remix|live|version|official|audio|video)[^)]*\)\s*$/i, '').trim()
      // Build entry
      songs.push({
        title: artist ? `${title} – ${artist}` : title,
        link: generateYouTubeLink(title, artist)
      })
      if (songs.length >= 10) break
    }

    return songs.length > 0 ? songs : null
  } catch (error) {
    console.error('Gemini API Error:', error)
    // Basic cooldown on rate-limit to avoid hammering
    const status = error?.status || error?.code || 0
    if (status === 429) {
      aiCooldownUntil = Date.now() + AI_COOLDOWN_MS
      console.warn(`AI rate limited. Cooling down until ${new Date(aiCooldownUntil).toISOString()}`)
    }
    return null
  }
}

// Main playlist endpoint
app.get("/playlist-ai", async (req, res) => {
  try {
    const mood = (req.query.prompt || "").trim()
    
    if (!mood) {
      return res.status(400).json({ 
        error: "Please provide a mood", 
        mood: "", 
        songs: [] 
      })
    }

    console.log(`Generating playlist for mood: "${mood}"`)

    // Try to serve from cache first
    let songs = null
    let usedAI = false
    const moodLower = mood.toLowerCase()
    const cached = aiCache.get(moodLower)
    if (cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
      songs = cached.songs
      usedAI = true
      console.log('Serving playlist from AI cache')
    }

    // If not cached, try to generate via AI (if enabled and not cooling down)
    if (!songs && AI_ENABLED && process.env.GOOGLE_API_KEY && process.env.GOOGLE_API_KEY !== 'your_gemini_api_key_here') {
      if (Date.now() >= aiCooldownUntil) {
        songs = await generateAIPlaylist(mood)
        if (songs && songs.length) {
          usedAI = true
          aiCache.set(moodLower, { ts: Date.now(), songs })
        }
      } else {
        console.warn('Skipping AI call due to cooldown window')
      }
    }

    // If AI not available, try non-AI generator (no key)
    if (!songs) {
      const nonAI = await generateNonAIPlaylist(mood)
      if (nonAI && nonAI.length) {
        songs = nonAI
        usedAI = false
        console.log('Using non-AI generated playlist (iTunes)')
      }
    }

    // Fallback to predefined playlists if everything else fails
    if (!songs) {
      console.log('Using fallback playlist')
      songs = fallbackPlaylists[moodLower] || fallbackPlaylists.chill
    }

    res.json({
      mood: mood,
      songs: songs,
      aiGenerated: usedAI
    })

  } catch (error) {
    console.error('Server Error:', error)
    res.status(500).json({ 
      error: "Failed to generate playlist", 
      mood: req.query.prompt || "", 
      songs: fallbackPlaylists.chill 
    })
  }
})

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ 
    status: "OK", 
    aiEnabled: !!(AI_ENABLED && process.env.GOOGLE_API_KEY && process.env.GOOGLE_API_KEY !== 'your_gemini_api_key_here'),
    aiCoolingDown: Date.now() < aiCooldownUntil,
    cacheTTLms: CACHE_TTL_MS
  })
})
const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`)
  console.log(`AI Mode: ${process.env.GOOGLE_API_KEY && process.env.GOOGLE_API_KEY !== 'your_gemini_api_key_here' ? 'Enabled (Gemini)' : 'Disabled (using fallback playlists)'}`)
})