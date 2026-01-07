function register({ registerVideoField }) {
  buildFormInputs(registerVideoField)
}

function buildFormInputs(registerVideoField) {
  for (const type of ['upload', 'update']) {
    // On the main tab, there is only one visible field.
    const mainTabOptions = { type, tab: 'main' }
    
    registerVideoField({
      name: 'senderResponsible',
      label: 'Broadcasting Responsibility',
      descriptionHTML: 'Name of the author/person responsible for the broadcast',
      type: 'input'
    }, mainTabOptions)

    // In the plugin settings, there is a hidden field for the number.
    const pluginTabOptions = { type }
    
    registerVideoField({
      name: 'videoNumber',
      label: 'Video-Nummer',
      descriptionHTML: 'Internal video number (not displayed in the frontend)',
      type: 'input'
    }, pluginTabOptions)
  }
}

export { register }
