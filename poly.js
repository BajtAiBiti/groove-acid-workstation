const POLY_PRESETS = {
  'Custom / Default (5 & 7)': [
    { len: 5, sound: 'pluck', steps: [1,0,1,0,0], mute: false },
    { len: 7, sound: 'fm', steps: [1,0,0,1,0,1,0], mute: false },
    { len: 11, sound: 'chord', steps: [1,0,0,0,1,0,0,1,0,0,0], mute: true }
  ],
  'Floating Points - LesAlpx (7-Step Arp)': [
    { len: 7, sound: 'pluck', steps: [1,1,0,1,0,1,0], mute: false },
    { len: 5, sound: 'chord', steps: [1,0,0,1,0], mute: false },
    { len: 11, sound: 'fm', steps: [1,0,0,0,0,1,0,0,1,0,0], mute: true }
  ],
  'Surgeon - La Real (5 & 7 Techno)': [
    { len: 5, sound: 'fm', steps: [1,0,1,1,0], mute: false },
    { len: 7, sound: 'perc', steps: [1,0,0,1,0,0,1], mute: false },
    { len: 9, sound: 'acidhigh', steps: [1,0,0,0,1,0,0,1,0], mute: true }
  ],
  'Plaid - Eyen (9 & 11 IDM)': [
    { len: 9, sound: 'pluck', steps: [1,0,1,0,0,1,0,1,0], mute: false },
    { len: 11, sound: 'fm', steps: [1,0,0,1,0,1,0,0,1,0,0], mute: false },
    { len: 5, sound: 'chord', steps: [1,0,0,0,1], mute: true }
  ],
  'Aphex Twin - Bucephalus (3 & 7 Bounce)': [
    { len: 3, sound: 'perc', steps: [1,1,0], mute: false },
    { len: 7, sound: 'acidhigh', steps: [1,0,1,0,1,0,0], mute: false },
    { len: 13, sound: 'fm', steps: [1,0,0,0,1,0,0,0,1,0,0,1,0], mute: true }
  ],
  'NIN - Closer (3 & 5 Industrial)': [
    { len: 3, sound: 'fm', steps: [1,0,1], mute: false },
    { len: 5, sound: 'chord', steps: [1,0,0,1,0], mute: false },
    { len: 7, sound: 'perc', steps: [1,0,1,0,0,1,0], mute: true }
  ]
};
