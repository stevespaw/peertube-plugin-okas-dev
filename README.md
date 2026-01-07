# PeerTube Plugin OKAS

A plugin for PeerTube that adds the "Broadcast Responsibility" field (person responsible for the broadcast) and a hidden field with the video number.

## Features

- **Send Responsibility Visible Field**: Displayed on the video viewing page with the ability to group by author
- **Video Number Hidden Field**: Only accessible via API
- **Data Retrieval API**: Endpoint to retrieve video number
- **Correct grouping**: When you click on the author name, the search opens for all videos by this author

## Installation

### Automatic installation (recommended)

1. **Log in to the PeerTube admin panel**
2. **Go to "Plugins/Themes" → "Search"**
3. **Search for "okas-dev" and click "Install"**

### Manual installation

1. **Clone repository:**
```bash
git clone https://github.com/yarkolife/peertube-plugin-ok.git
cd peertube-plugin-ok
```

2. **Install build dependencies:**
```bash
npm install esbuild --save-dev
```

3. **Create plugin:**
```bash
npm run build
```

4. **Install to PeerTube:**
   - Go to admin panel
   - "Plugins/Themes" → "Local"
   - Upload the ZIP archive of the plugin

peertube-cli plugins install --path /app/data/storage/cappital/peertube-plugin-okas-dev --url https://video.media.com --username root --password AdminPassword

## Usage

### Adding data to videos

When uploading or editing videos, you will see:
- **On the main tab**: Sending Responsibility field for the author's name
- **In the plugin settings**: “Video number” field for the internal number

### Display in the frontend

The video viewing page displays:
- "Sending responsibility" field with a clickable link to search for all of the author's videos
- The video number is NOT displayed

##API

**Important:** All API endpoints of the plugin use the `/router/` prefix (default in PeerTube).

### Get video by ID (UUID or number)
```
GET /plugins/okas-dev/router/videos/:id?channel=channelName
```

**Example request:**
```bash
# By number (if id is not in UUID format)
curl -H "Accept: application/json" \
  "https://lokalmedial.de/plugins/okas-dev/router/videos/17911?channel=okmq"

# By UUID (passed to standard API)
curl -H "Accept: application/json" \
  "https://lokalmedial.de/plugins/okas-dev/router/videos/d14a4d6e-9bff-4af7-804b-d37c75583873"
```

**Answer:**
```json
{
  "uuid": "d14a4d6e-9bff-4af7-804b-d37c75583873",
  "name": "Video title",
  "url": "https://lokalmedial.de/videos/watch/d14a4d6e-9bff-4af7-804b-d37c75583873",
  "pluginData": {
    "videoNumber": "17911",
    "senderResponsible": "John Doe"
  },
  ...
}
```

### Get video number
```
GET /plugins/okas-dev/router/video/:uuid/number
```

**Example request:**
```bash
curl -H "Accept: application/json" \
  "https://lokalmedial.de/plugins/okas-dev/router/video/d14a4d6e-9bff-4af7-804b-d37c75583873/number"
```

**Answer:**
```json
{
  "videoNumber": "17911"
}
```

### Get video by number
```
GET /plugins/okas-dev/router/videos/by-number/:number?channel=channelName
```

**Example request:**
```bash
# Search all videos
curl -H "Accept: application/json" \
  "https://lokalmedial.de/plugins/okas-dev/router/videos/by-number/17911"

# Search in specific channel (recommended for better performance)
curl -H "Accept: application/json" \
  "https://lokalmedial.de/plugins/okas-dev/router/videos/by-number/17911?channel=okmq"
```

**Answer:**
```json
{
  "uuid": "d14a4d6e-9bff-4af7-804b-d37c75583873",
  "name": "Video title",
  "url": "https://lokalmedial.de/videos/watch/d14a4d6e-9bff-4af7-804b-d37c75583873",
  "pluginData": {
    "videoNumber": "17911",
    "senderResponsible": "John Doe"
  },
  ...
}
```

### API error
- `404`: Video number not found
- `500`: Internal server error

### Note
In PeerTube, all plugin routes are automatically prefixed with `/router/`. This is the default behavior and cannot be changed. The correct path is always `/plugins/{plugin-name}/router/{route}`.

## Requirements

- PeerTube version 5.2.0 or higher
- Node.js to build (if installed from source)

## License

GNU Affero General Public License v3.0

## Support

If you have any questions or suggestions, please create an issue in this repository.

---

## Development

### Plugin structure

- `main.js` - Server-side plugin logic
- `client/video-edit-client-plugin.js` - Form fields for video upload/editing
- `client/video-watch-client-plugin.js` - Display metadata on the video page
- `dist/` - Compiled client scripts

### Local development

1. Clone repository
2. `npm install` 
3. `npm run build`
4. Test plugin in PeerTube development environment