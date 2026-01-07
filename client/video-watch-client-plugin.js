function register({ registerHook }) {
  registerHook({
    target: 'filter:video-watch.video-plugin-metadata.result',
    handler: async (metadata, { video }) => {
      const pluginData = video.pluginData
      if (!pluginData) {
        // We are removing all old Broadcasting Responsibility fields even if there is no pluginData.
        return metadata.filter(item => item.label !== 'Broadcasting Responsibility')
      }

      // We are removing all existing Broadcasting Responsibility fields before adding a new one.
      const filteredMetadata = metadata.filter(item => item.label !== 'Broadcasting Responsibility')

      // We are only showing one field - senderResponsible
      if (pluginData.senderResponsible) {
        const authorName = pluginData.senderResponsible
        // Searching by tag is the only method that works.
        const searchUrl = `/search?tagsOneOf=${encodeURIComponent(authorName)}&searchTarget=local`
        
        // We insert it at the very beginning of the array (index 0).
        filteredMetadata.unshift({
          label: 'Sendeverantwortung',
          safeHTML: `<a href="${searchUrl}">${authorName}</a>`
        })
      }

      return filteredMetadata
    }
  })
}

export { register }