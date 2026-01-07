async function register({ registerHook, storageManager, getRouter, peertubeHelpers }) {
  const logger = peertubeHelpers.logger
  
  logger.info('OKAS-Plugin: The plugin is loading, version 1.0.34')

  // API router for retrieving the video number.
  {
    const router = getRouter()
    logger.info('OKAS-Plugin: Router received, registering endpoints')
    
    // API endpoint for retrieving the video number.
    router.get('/video/:uuid/number', async (req, res) => {
      try {
        const videoUuid = req.params.uuid
        const result = await storageManager.getData('okas-metadata-' + videoUuid)
        
        if (!result || !result.videoNumber) {
          return res.status(404).json({ error: 'Video number not found' })
        }
        
        res.json({ videoNumber: result.videoNumber })
      } catch (err) {
        res.status(500).json({ error: err.message })
      }
    })
    
    // API endpoint for retrieving videos by number or UUID.
    // Usage: GET /plugins/okas-dev/router/videos/:id
    // where id can be a UUID or a video number.
    router.get('/videos/:id', async (req, res) => {
      try {
        const id = req.params.id
        const channel = req.query.channel || null
        
        logger.info(`OKAS-Plugin: Video request #${id}, channel: ${channel}`)
        
        // We are generating headers for the requests.
        const headers = { 'Accept': 'application/json' }
        
        // We are checking if the ID is a UUID (format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        
        // If it's a UUID, we simply proxy the request to the standard API.
        if (uuidRegex.test(id)) {
          const protocol = req.protocol || (req.secure ? 'https' : 'http')
          const host = req.get('host') || req.hostname || 'lokalmedial.de'
          const baseUrl = `${protocol}://${host}`
          
          let fetch
          try {
            fetch = global.fetch || require('node-fetch')
          } catch (e) {
            fetch = null
          }
          
          const makeRequest = async (url) => {
            if (fetch) {
              const response = await fetch(url, { headers })
              if (!response.ok) throw new Error(`HTTP ${response.status}`)
              return await response.json()
            } else {
              const http = require('http')
              const https = require('https')
              const { URL } = require('url')
              
              return new Promise((resolve, reject) => {
                const urlObj = new URL(url)
                const client = urlObj.protocol === 'https:' ? https : http
                
                client.get(url, { headers }, (res) => {
                  let data = ''
                  res.on('data', chunk => data += chunk)
                  res.on('end', () => {
                    try {
                      resolve(JSON.parse(data))
                    } catch (e) {
                      reject(e)
                    }
                  })
                }).on('error', reject)
              })
            }
          }
          
          try {
            const video = await makeRequest(`${baseUrl}/api/v1/videos/${id}`)
            res.json(video)
            return
          } catch (err) {
            res.status(404).json({ error: 'Video not found' })
            return
          }
        }
        
        // If it's not a UUID, we assume it's the video number.
        const videoNumber = id
        let foundUuid = null
        
        // We get the baseUrl from the request.
        const protocol = req.protocol || (req.secure ? 'https' : 'http')
        const host = req.get('host') || req.hostname || 'lokalmedial.de'
        const baseUrl = `${protocol}://${host}`
        
        // We use the built-in fetch (Node.js 18+) or a fallback.
        let fetch
        try {
          fetch = global.fetch || require('node-fetch')
        } catch (e) {
          // Fallback to built-in Node.js modules
          fetch = null
        }
          
        // Function for searching within the list of videos.
        const searchInVideoList = async (videos) => {
          // We check each video in parallel.
          const checks = videos.map(async (video) => {
            if (!video.uuid) return null
            
            // First, we check the pluginData from the API response (if available).
            if (video.pluginData && video.pluginData.videoNumber) {
              const vidNumber = String(video.pluginData.videoNumber)
              if (vidNumber === String(videoNumber)) {
                logger.debug(`OKAS-Plugin: Video found using pluginData: UUID ${video.uuid}, number ${vidNumber}`)
                return video.uuid
              }
            }
            
            // If pluginData is not present in the response, we check the metadata from storage.
            const metadata = await storageManager.getData('okas-metadata-' + video.uuid)
            if (metadata && (metadata.videoNumber === videoNumber || metadata.videoNumber === String(videoNumber))) {
              logger.debug(`OKAS-Plugin: Video found using metadata: UUID ${video.uuid}, номер ${metadata.videoNumber}`)
              return video.uuid
            }
            return null
          })
          
          const results = await Promise.all(checks)
          return results.find(uuid => uuid !== null) || null
        }
        
        // Function for HTTP requests
        const makeRequest = async (url) => {
          logger.debug(`OKAS-Plugin: Отправка запроса к ${url}`)
          
          if (fetch) {
            const response = await fetch(url, { headers })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return await response.json()
          } else {
            // Fallback to built-in Node.js modules
            const http = require('http')
            const https = require('https')
            const { URL } = require('url')
            
            return new Promise((resolve, reject) => {
              const urlObj = new URL(url)
              const client = urlObj.protocol === 'https:' ? https : http
              
              const options = {
                hostname: urlObj.hostname,
                port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
                path: urlObj.pathname + urlObj.search,
                method: 'GET',
                headers: headers
              }
              
              const req = client.request(options, (res) => {
                let data = ''
                res.on('data', chunk => data += chunk)
                res.on('end', () => {
                  try {
                    const result = JSON.parse(data)
                    logger.debug(`OKAS-Plugin: Response received, status: ${res.statusCode}, number of videos: ${result.data ? result.data.length : 0}`)
                    resolve(result)
                  } catch (e) {
                    reject(e)
                  }
                })
              })
              
              req.on('error', reject)
              req.end()
            })
          }
        }
        
        // If a channel is specified, we search within that channel.
        if (channel) {
          const url = `${baseUrl}/api/v1/video-channels/${channel}/videos?count=100&start=0&withPluginData=1&sort=-publishedAt`
          logger.info(`OKAS-Plugin: Запрос к ${url}`)
          try {
            const result = await makeRequest(url)
            if (!result.data || result.data.length === 0) {
              logger.info(`OKAS-Plugin: Channel ${channel}: No data available, search completed.`)
            } else {
              logger.info(`OKAS-Plugin: Channel ${channel}: received ${result.data.length} semi-finished video (first page only)`)
              foundUuid = await searchInVideoList(result.data)
              if (foundUuid) {
                logger.info(`OKAS-Plugin: Video found on the first page, UUID: ${foundUuid}`)
              } else {
                logger.warn(`OKAS-Plugin: Video with a number ${videoNumber} not found among ${result.data.length} video`)
              }
            }
          } catch (err) {
            logger.error(`OKAS-Plugin: Error during request ${url}: ${err.message}`)
          }
        } else {
          // We are searching in all videos (we are limiting the search).
          let start = 0
          const count = 100
          const maxPages = 10 // We are imposing restrictions for optimization purposes.
          
          for (let i = 0; i < maxPages; i++) {
            const url = `${baseUrl}/api/v1/videos?count=${count}&start=${start}&withPluginData=1`
            logger.info(`OKAS-Plugin: Request to ${url}`)
            try {
              const result = await makeRequest(url)
              if (!result.data || result.data.length === 0) break
              
              foundUuid = await searchInVideoList(result.data)
              if (foundUuid) break
              
              if (result.data.length < count) break
              start += count
            } catch (err) {
              logger.error(`OKAS-Plugin: Error during request ${url}: ${err.message}`)
              break
            }
          }
        }
        
        if (foundUuid) {
          // We obtain complete video data via an HTTP request.
          try {
            const videoUrl = `${baseUrl}/api/v1/videos/${foundUuid}`
            logger.info(`OKAS-Plugin: Video UUID found ${foundUuid} for the request ${videoNumber}`)
            const foundVideo = await makeRequest(videoUrl)
            logger.info(`OKAS-Plugin: Video successfully received. ${foundUuid}`)
            res.json(foundVideo)
          } catch (err) {
            logger.error(`OKAS-Plugin: Error retrieving video. ${foundUuid}: ${err.message}`)
            res.status(404).json({ error: 'Video not found' })
          }
        } else {
          logger.warn(`OKAS-Plugin: Video with a number ${videoNumber} Not found in the channel. ${channel || 'all channels'}`)
          res.status(404).json({ error: `Video with number ${videoNumber} not found` })
        }
      } catch (err) {
        logger.error(`OKAS-Plugin: Critical error while searching for video #${id}: ${err.message}`, { err })
        res.status(500).json({ error: err.message })
      }
    })
    
    // API endpoint for retrieving videos by number (old path for backward compatibility)
    // Usage: GET /plugins/okas-dev/router/videos/by-number/:number?channel=okmq
    router.get('/videos/by-number/:number', async (req, res) => {
      try {
        const videoNumber = req.params.number
        const channel = req.query.channel || null
        
        logger.info(`OKAS-Plugin (by-number): Video request #${videoNumber}, channel: ${channel}`)
        
        // We are generating headers for the requests.
        const headers = { 'Accept': 'application/json' }
        
        let foundUuid = null
        
        // We get the baseUrl from the request.
        const protocol = req.protocol || (req.secure ? 'https' : 'http')
        const host = req.get('host') || req.hostname || 'lokalmedial.de'
        const baseUrl = `${protocol}://${host}`
        
        // We use the built-in fetch (Node.js 18+) or a fallback.
        let fetch
        try {
          fetch = global.fetch || require('node-fetch')
        } catch (e) {
          // Fallback to built-in Node.js modules
          fetch = null
        }
          
        // Function for searching within the list of videos.
        const searchInVideoList = async (videos) => {
          // We check each video in parallel.
          const checks = videos.map(async (video) => {
            if (!video.uuid) return null
            
            // First, we check the pluginData from the API response (if available).
            if (video.pluginData && video.pluginData.videoNumber) {
              const vidNumber = String(video.pluginData.videoNumber)
              if (vidNumber === String(videoNumber)) {
                logger.debug(`OKAS-Plugin: Video found using pluginData: UUID${video.uuid}, number ${vidNumber}`)
                return video.uuid
              }
            }
            
            // If pluginData is not present in the response, we check the metadata from storage.
            const metadata = await storageManager.getData('okas-metadata-' + video.uuid)
            if (metadata && (metadata.videoNumber === videoNumber || metadata.videoNumber === String(videoNumber))) {
              logger.debug(`OKAS-Plugin: Video found using metadata: UUID ${video.uuid}, number ${metadata.videoNumber}`)
              return video.uuid
            }
            return null
          })
          
          const results = await Promise.all(checks)
          return results.find(uuid => uuid !== null) || null
        }
        
        // Function for HTTP requests
        const makeRequest = async (url) => {
          logger.debug(`OKAS-Plugin (by-number): Sending a request to ${url}`)
          
          if (fetch) {
            const response = await fetch(url, { headers })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return await response.json()
          } else {
            // Fallback to built-in Node.js modules
            const http = require('http')
            const https = require('https')
            const { URL } = require('url')
            
            return new Promise((resolve, reject) => {
              const urlObj = new URL(url)
              const client = urlObj.protocol === 'https:' ? https : http
              
              const options = {
                hostname: urlObj.hostname,
                port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
                path: urlObj.pathname + urlObj.search,
                method: 'GET',
                headers: headers
              }
              
              const req = client.request(options, (res) => {
                let data = ''
                res.on('data', chunk => data += chunk)
                res.on('end', () => {
                  try {
                    const result = JSON.parse(data)
                    logger.debug(`OKAS-Plugin (by-number): Response received, status: ${res.statusCode}, number of videos: ${result.data ? result.data.length : 0}`)
                    resolve(result)
                  } catch (e) {
                    reject(e)
                  }
                })
              })
              
              req.on('error', reject)
              req.end()
            })
          }
        }
        
        // If a channel is specified, we search within that channel.
        if (channel) {
          const url = `${baseUrl}/api/v1/video-channels/${channel}/videos?count=100&start=0&withPluginData=1&sort=-publishedAt`
          logger.info(`OKAS-Plugin (by-number): Request to ${url}`)
          try {
            const result = await makeRequest(url)
            if (!result.data || result.data.length === 0) {
              logger.info(`OKAS-Plugin (by-number): Channel ${channel}: No data available, search completed.`)
            } else {
              logger.info(`OKAS-Plugin (by-number): Channel ${channel}: received ${result.data.length} video (first page only)`)
              foundUuid = await searchInVideoList(result.data)
              if (foundUuid) {
                logger.info(`OKAS-Plugin (by-number): Video found on the first page, UUID: ${foundUuid}`)
              }
            }
          } catch (err) {
            logger.error(`OKAS-Plugin (by-number): Error during request ${url}: ${err.message}`)
          }
        } else {
          // We are searching in all videos (we are limiting the search).
          let start = 0
          const count = 100
          const maxPages = 10 // We are imposing restrictions for optimization purposes.
          
          for (let i = 0; i < maxPages; i++) {
            const url = `${baseUrl}/api/v1/videos?count=${count}&start=${start}&withPluginData=1`
            logger.info(`OKAS-Plugin (by-number): Request to ${url}`)
            try {
              const result = await makeRequest(url)
              if (!result.data || result.data.length === 0) break
              
              foundUuid = await searchInVideoList(result.data)
              if (foundUuid) break
              
              if (result.data.length < count) break
              start += count
            } catch (err) {
              logger.error(`OKAS-Plugin (by-number): Error during request ${url}: ${err.message}`)
              break
            }
          }
        }
        
        if (foundUuid) {
          // We obtain complete video data via an HTTP request.
          try {
            const videoUrl = `${baseUrl}/api/v1/videos/${foundUuid}`
            logger.info(`OKAS-Plugin (by-number): Video UUID found ${foundUuid} for the request ${videoNumber}`)
            const foundVideo = await makeRequest(videoUrl)
            logger.info(`OKAS-Plugin (by-number): Video successfully received. ${foundUuid}`)
            res.json(foundVideo)
          } catch (err) {
            logger.error(`OKAS-Plugin (by-number): Error retrieving video. ${foundUuid}: ${err.message}`)
            res.status(404).json({ error: 'Video not found' })
          }
        } else {
          logger.warn(`OKAS-Plugin (by-number): Video with a number ${videoNumber} Not found in the channel. ${channel || 'all channels'}`)
          res.status(404).json({ error: `Video with Number ${videoNumber} not found` })
        }
      } catch (err) {
        logger.error(`OKAS-Plugin (by-number): Critical error while searching for video #${videoNumber}: ${err.message}`, { err })
        res.status(500).json({ error: err.message })
      }
    })
    
    logger.info('OKAS-Plugin: All endpoints have been registered: /video/:uuid/number, /videos/:id, /videos/by-number/:number')
  }

  // Saving and restoring metadata
  {
    registerHook({
      target: 'action:api.video.updated',
      handler: ({ video, body }) => {
        console.log('=== OKAS Plugin: action:api.video.updated was called ===')
        console.log('Video UUID:', video ? video.uuid : 'No video object found.')
        console.log('Body:', JSON.stringify(body, null, 2))
        
        const pluginData = body.pluginData
        console.log('Plugin Data:', pluginData)
        
        if (!pluginData) {
          console.log('OKAS Plugin: No pluginData, exiting.')
          return
        }

        // NEW CODE: Adding the author's name to the search tags.
        if (pluginData.senderResponsible) {
          const authorName = pluginData.senderResponsible.trim()
          console.log('OKAS Plugin: Найден автор:', authorName)
          console.log('OKAS Plugin: Текущие теги до изменения:', body.tags)
          
          // Initialize the tags if they don't exist.
          if (!body.tags) {
            body.tags = []
            console.log('OKAS Plugin: Empty tags have been initialized.')
          }
          
          // Add the author to the tags if he/she is not already there.
          if (!body.tags.includes(authorName)) {
            if (body.tags.length < 5) {
              // If there is space, we add it.
              body.tags.push(authorName)
              console.log('OKAS Plugin: Author tag added:', authorName)
            } else {
              // If there is no space, we replace the last tag.
              const oldTag = body.tags[4]
              body.tags[4] = authorName
              console.log(`OKAS Plugin: Replaced tag "${oldTag}" on "${authorName}" (limit 5 tags)`)
            }
            console.log('OKAS Plugin: Tags after modification:', body.tags)
          } else {
            console.log('OKAS Plugin: The author is already in the tags, skipping.')
          }
        } else {
          console.log('OKAS Plugin: No senderResponsible found in pluginData')
        }

        const json = {
          senderResponsible: pluginData.senderResponsible || '',
          videoNumber: pluginData.videoNumber || ''
        }

        // We save the data only if it exists.
        if (json.senderResponsible || json.videoNumber) {
          console.log('OKAS Plugin: Saving metadata:', json)
          storageManager.storeData('okas-metadata-' + video.uuid, json)
        }
        
        console.log('=== OKAS Plugin: action:api.video.updated завершён ===')
      }
    })

    // We will also try a hook for creating videos.
    registerHook({
      target: 'action:api.video.uploaded',
      handler: ({ video, body }) => {
        console.log('=== OKAS Plugin: action:api.video.uploaded was called ===')
        console.log('Video:', video)
        console.log('Body tags:', body.tags)
        
        const pluginData = body.pluginData
        if (pluginData && pluginData.senderResponsible) {
          const authorName = pluginData.senderResponsible.trim()
          console.log('OKAS Plugin (uploaded): The author has been found:', authorName)
          
          if (!body.tags) {
            body.tags = []
          }
          
          if (!body.tags.includes(authorName)) {
            if (body.tags.length < 5) {
              body.tags.push(authorName)
              console.log('OKAS Plugin (uploaded): Author tag added:', authorName)
            } else {
              body.tags[4] = authorName
              console.log('OKAS Plugin (uploaded): The last tag has been replaced with:', authorName)
            }
            console.log('OKAS Plugin (uploaded): Final tags:', body.tags)
          }
        }
      }
    })

    registerHook({
      target: 'filter:api.video.get.result',
      handler: async (video) => {
        if (!video) return video
        if (!video.pluginData) video.pluginData = {}

        const result = await storageManager.getData('okas-metadata-' + video.uuid)
        if (result) {
          Object.assign(video.pluginData, result)
        }

        return video
      }
    })

  }
}

async function unregister() {
  return
}

module.exports = {
  register,
  unregister
}