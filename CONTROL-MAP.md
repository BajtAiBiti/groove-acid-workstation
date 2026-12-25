# Musician's control map and regression checklist

Start with transport stopped in a disposable profile. Use the existing examples only for inspection. Keep authored material intact and leave unknown sections unclassified.

## Which setting changes what?

| Task | Where | Scope and expected behavior |
|---|---|---|
| Inspect style examples | Drums, 303, Poly preset menus | 29 drum options, 20 bass options and six poly options including default. Disco, funk, house, techno and other styles are represented. Compare visible step occupancy, accents, slide and lane length separately. A preset can replace edits. Save first. |
| Edit dynamics | Drums → Instrument → Step | A velocity override belongs to one step. Use groove velocity clears the override. An off step remains off. Ghost and accent settings are shared performance controls. |
| Change timbre | Drum Sound, Tune, Decay | Tune changes the whole lane by semitones. A lower playback rate lengthens a local sample. Decay truncates a source and cannot extend it past its real end. |
| Shape bass | 303 Bass | Cutoff and resonance shape the filter. Drive sets saturation. Tune and fine pitch control pitch. Accent, slide and gate interact with step data. Attack, decay, release and envelope amount affect articulation. These controls do not filter an unrelated sample lane. |
| Understand cycles | Poly → individual length selectors | Each lane wraps at its own step count. Shortening can trim tail steps. Check a saved copy before reducing length. Inspect ABAC separately from the scene chain. |
| Isolate a mix change | Mixer & FX | Level, pan, low shelf and high shelf are per-channel. Bus gain affects a group. Master EQ, limiter, macros and sidechain operate beyond the dry preview. Mute and solo can invalidate an estimate. |
| Select an authorized sound | Load Sample Library | Index metadata, search, check format and verify the destination before loading. A filename category is a guess. Only explicitly selected short audio is decoded for assignment. |
| Inspect a recording | Song Workbench → One-file | Confirm the real source type and grid assumptions. Arrow controls browse observed or edited cells in this page. A question mark is unknown. Use fidelity mode to retain unclassified audio. |
| Compare one hit | Match selected original source clip → shortlist → Preview | Up to eight eligible entries in page order. Inspect duration ratio, RMS, band and envelope differences. Compare velocity at the same step. No preview setting is applied automatically. |
| Organize a set | Scenes → Arranger → Setlist | A scene stores a pattern snapshot. Blocks reference scene slots. A setlist is a collection of snapshots with optional tempo ramp. A portable project captures supported arrangements and scenes together. |
| Reopen safely | Project JSON | Inspect warnings, confirm replacement, then check missing lanes and manually select each original one-shot. Keep portable JSON separate from source media. |
| Learn an unfamiliar control | Field guide, Function tutorial, Browse all modules | The field guide covers tasks. Context help follows the selected area. Navigation can be tested without playback. |

## Repeatable checks

- [ ] Verify desktop panel width, first panel position, 48 px knobs, popup focus and keyboard access. Repeat at laptop and narrow widths.
- [ ] Use a disposable session. Change one velocity, tune, cutoff and mixer control. Confirm unrelated controls retain values. Restore each value.
- [ ] Confirm a scene can hold independent settings, and reload a two-bar reference. Check the warning for empty slots.
- [ ] Test rejected formats, authorization withdrawal, cancellation and stale shortlist results. Never infer instrument identity from filenames.
- [ ] Import one authorized source. Verify unknown cells remain unknown and original source coverage is retained before edits. Mute one observed marker in a test copy and compare coverage.
- [ ] Change only one preview parameter per trial. Record raw and dry values separately. Close preview and confirm original settings.
- [ ] Save both checkpoint and portable metadata. Reload in the same profile. Verify the replacement gate, missing lanes, relink destination and manual selection.
- [ ] Test malformed JSON and unsupported historical state in isolation. Ensure rejection leaves current edits intact.
- [ ] Review remaining inventory entries in a safe test mode. Recording, exporting, device permissions, generation and playback are outside this silent checklist.

## Chrome inventory

Each row is a distinct ID or control type and caption seen in a fresh V5 session. Repeated controls without IDs are grouped. The view is the first place encountered. Some labels are shortened. Numeric transitions show keyboard input and visible value changes only. Inventory means located without an individual value test. Hidden dialogs, dynamic states and external hardware are not exhaustively covered.


### Drums

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| v5-guide-open | Field guide | — | inventory |
| mobile-live-open | Mobile Live | — | inventory |
| button | Tutorial: Mobile Live and offline | — | inventory |
| button | ▥ Studio | — | inventory |
| button | ☷ Mixer & FX | — | inventory |
| button | ◉ Song Workbench | — | inventory |
| button | ? Learn & resources | — | inventory |
| ga-project-open | Project JSON | — | inventory |
| ga-library-open | Load Sample Library | — | inventory |
| v4-controls-toggle | ⌕ Controls | — | inventory |
| v3-tutorial-context | ? Function tutorial | — | inventory |
| playBtn | Start transport | — | inventory |
| bpm | Changes sequencer tempo, in beats per minute. | 105/155/1 | 122 to 123 |
| swing | Shifts alternating steps later for rhythmic feel. | 50/68/1 | 54 to 55 |
| vol | Adjusts final output level. | 0/100/1 | 75 to 76 |
| v4-transport-more | ⋯ Transport tools | — | inventory |
| submit | ▥ Drums | — | inventory |
| submit | ≋ 303 Bass | — | inventory |
| submit | ▧ Poly | — | inventory |
| submit | 4. Samples & Vocals | — | inventory |
| submit | 5. Chord Stabs | — | inventory |
| submit | 6. Key Mapper | — | inventory |
| submit | 7. Jam Pads | — | inventory |
| SUMMARY | ☰ Browse all modules | — | inventory |
| drumPreset | Drum Preset 70s Disco 4/4 Nu-Disco Groove French Filter House Chic Boogie P-Funk S | — | inventory |
| globalKitSel | Kit Custom / mixed 909 Techno 808 Electro 707 House 606-style compact 727-style pe | — | inventory |
| button | Tutorial: Drum computer | — | inventory |
| hatChoke | Hat Choke | — | inventory |
| hatGhostVel | Sets the level of ghost hi-hat steps. | 25/85/1 | 40 to 41 |
| kickAccVel | Sets the accented kick level. | 75/100/1 | 95 to 96 |
| drumEditVoice | Instrument Kick Snare/Clap Closed Hat Open Hat Rim/Perc | — | inventory |
| drumEditStep | Step 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 | — | inventory |
| drumEditVel | Adjusts the velocity for the currently selected drum step or voice | 1/100/1 | 95 to 96 |
| drumEditAuto | Use groove velocity | — | inventory |
| drumEditTune | Changes the currently selected drum voice tuning. | -12/12/1 | 0 to 1 |
| drumEditDecay | Changes decay of the currently selected drum voice. | 50/200/5 | 100 to 105 |
| drumEditResetVoice | Reset sound | — | inventory |
| button | Choose Kick sound | — | inventory |
| select-one | 909-style punch 808-style deep 707-style short 606-style compact 727-style low per | — | inventory |
| submit | M | — | inventory |
| submit | S | — | inventory |
| submit | step on | — | inventory |
| submit | step | — | inventory |
| button | Choose Snare / clap sound | — | inventory |
| select-one | 909-style snap 808-style soft body 707-style bright 606-style dry 727-style slap S | — | inventory |
| button | Choose Closed hat sound | — | inventory |
| select-one | 909-style crisp 808-style metallic 707-style airy 606-style tight 727-style shaker | — | inventory |
| button | Choose Open hat sound | — | inventory |
| select-one | 909-style open 808-style long 707-style short 606-style narrow 727-style wash Open | — | inventory |
| button | Choose Percussion sound | — | inventory |
| select-one | 909-style crisp rim 808-style ping 707-style click 606-style dry rim 727-style per | — | inventory |
| button | Afrobeat 3-2 | — | inventory |
| button | UK Garage 2-Step | — | inventory |
| button | IDM Glitch Polyrhythm | — | inventory |
| button | Dub Techno Shuffle | — | inventory |
| button | Apply All Lanes | — | inventory |
| range | Sets number of hits in the Euclidean pattern. | 0/16/1 | inventory |
| range | Offsets the Euclidean pattern before applying. | 0/15/1 | inventory |
| range | Sets fill density of the Euclidean pattern. | 0/100/1 | inventory |
| button | Euclid | — | inventory |
| songModeOn | Song Mode | — | inventory |
| songLoopOn | Loop Song | — | inventory |
| songAddBlockBtn | + Add Block | — | inventory |
| songPresetClubBtn | Club 8-Block Preset | — | inventory |
| songRestartBtn | ⏮ Bar 1 | — | inventory |
| submit | Delete block | — | inventory |
| select-one | Pat A Pat B Pat C Pat D Pat E Pat F Pat G Pat H | — | inventory |
| select-one | 1 Bar 2 Bars 4 Bars 8 Bars | — | inventory |
| button | Tutorial: Scenes and song arranger | — | inventory |
| patChainOn | Auto-Chain | — | inventory |
| patChainLen | 1 Bar / Slot 2 Bars / Slot | — | inventory |
| patStoreBtn | Save current Drums, 303 & Polymeters into the selected slot | — | inventory |
| patClearBtn | Clear active slot | — | inventory |
| submit | A [F1] READY | — | inventory |
| submit | B [F2] EMPTY | — | inventory |
| submit | C [F3] EMPTY | — | inventory |
| submit | D [F4] EMPTY | — | inventory |
| submit | E [F5] EMPTY | — | inventory |
| submit | F [F6] EMPTY | — | inventory |
| submit | G [F7] EMPTY | — | inventory |
| submit | H [F8] EMPTY | — | inventory |
| button | Tutorial: DJ filter and performance FX | — | inventory |
| button | Tutorial: Learn mode | — | inventory |

### 303

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| button | Choose 303 Bass sound | — | inventory |
| bassPreset | 303 / Bass Preset Phuture - Acid Tracks Giorgio Moroder - 16ths Chic - Disco Octav | — | inventory |
| waveType | Wave Saw Square | — | inventory |
| cutoff | Sets the 303 low-pass filter cutoff. | 180/4200/1 | 1100 to 1101 |
| res | Emphasizes the frequency around the 303 filter cutoff. | 1/18/1 | 8 to 9 |
| drive | Adjusts 303 waveshaper saturation amount. | 1/6/0.2 | 2.2 to 2.4 |
| bassMute | M | — | inventory |
| bassSolo | S | — | inventory |
| mutate303Btn | Generate rhythmic acid octave jumps, accents, and slides | — | inventory |
| button | ⓘ How it works | — | inventory |
| shiftLeft303 | Rotate 303 notes, accents & slides 1 step left | — | inventory |
| shiftRight303 | Rotate 303 notes, accents & slides 1 step right | — | inventory |
| octDown303 | Transpose active 303 notes down 1 octave | — | inventory |
| octUp303 | Transpose active 303 notes up 1 octave | — | inventory |
| acidScaleSelect | Scale Lock C Minor Pentatonic C Phrygian Dominant C Dorian Chromatic (All) | — | inventory |
| quantizeScale303 | Snap all active 303 notes to the chosen scale | — | inventory |
| v2-303-tuneSemitones | Transposes the 303 oscillator in semitones. | -12/12/1 | 0 to 1 |
| v2-303-fineCents | Fine-adjusts the 303 oscillator pitch. | -50/50/1 | 0 to 1 |
| v2-303-envMod | Controls depth of the 303 filter envelope. | 0/100/1 | 40 to 41 |
| v2-303-decayMs | Changes how quickly the 303 filter envelope settles. | 35/650/5 | 160 to 165 |
| v2-303-accent | Sets the filter and level boost of accented 303 notes. | 0/100/1 | 65 to 66 |
| v2-303-slideMs | Sets the glide time between slide-marked notes. | 10/250/5 | 90 to 95 |
| v2-303-gate | Sets the length of a 303 note relative to a step. | 25/110/1 | 95 to 96 |
| v2-303-attackMs | Sets the initial 303 gain ramp time. | 2/20/1 | 3 to 4 |
| v2-303-releaseMs | Sets the final 303 gain ramp time. | 8/100/2 | 24 to 26 |
| v2-303-reset | Reset voice | — | inventory |
| lfo303On | 303 Filter LFO | — | inventory |
| lfo303Shape | Shape Smooth Sine Build-Up Rise (Ramp Up) Acid Drop (Ramp Down) Triangle Wave Samp | — | inventory |
| lfo303Rate | Cycle 1 Bar (16 steps) 2 Bars (32 steps) 4 Bars (64 steps) 8 Bars (Full ABAC) | — | inventory |
| lfo303Depth | Sets depth of the acid filter modulation. | 0/100/1 | 65 to 66 |
| submit | B2 | — | inventory |
| submit | Toggle Accent | — | inventory |
| submit | Toggle Slide | — | inventory |
| submit | B1 | — | inventory |
| submit | C2 | — | inventory |
| submit | C3 | — | inventory |
| submit | D#3 | — | inventory |
| submit | D#2 | — | inventory |

### Poly

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| polyPreset | Song Polymeter Preset Custom / Default (5 & 7) Floating Points - LesAlpx (7-Step A | — | inventory |
| abacArrange | Auto ABAC ABAD Arrangement | — | inventory |
| abacPresetSel | Classic ABAC ABAD Club Build (AAAB AAAD) Dub Tension (AACA AADA) Peak Roller (ABAB | — | inventory |
| button | Tutorial: Polymeter, chords and arrangement sections | — | inventory |
| select-one | A (Base) B (Lift) C (Drop) D (Fill) | — | inventory |
| button | Choose Polymeter 1 sound | — | inventory |
| select-one | Shortening trims tail steps; extending adds disabled steps. | — | inventory |
| select-one | Synth Voice SH-101 Pluck FM Metallic Bell Juno Minor-9th Stab High 303 Squelch 808 | — | inventory |
| submit | Distribute evenly spaced Euclidean hits across odd steps | — | inventory |
| submit | C4 | — | inventory |
| submit | 2 | — | inventory |
| submit | F4 | — | inventory |
| submit | 4 | — | inventory |
| submit | 5 | — | inventory |
| button | Choose Polymeter 2 sound | — | inventory |
| submit | C5 | — | inventory |
| submit | 3 | — | inventory |
| submit | G5 | — | inventory |
| submit | C6 | — | inventory |
| submit | 7 | — | inventory |
| button | Choose Polymeter 3 sound | — | inventory |
| submit | 6 | — | inventory |
| submit | A#4 | — | inventory |
| submit | 9 | — | inventory |
| submit | 10 | — | inventory |
| submit | 11 | — | inventory |

### Samples

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| samplerVol | Adjusts volume of the existing sample pads. | 0/130/1 | 95 to 96 |
| vocalVibe | Vocal Vibe Classic Chicago House 90s Rave / Warehouse 808 Electro Vocoder Dub Sire | — | inventory |
| submit | [Q] "Jack Your Body" | — | inventory |
| button | Choose Sample 1 sound | — | inventory |
| checkbox | Voice | — | inventory |
| range | Changes playback pitch ratio of this sample slot. | 0.5/2.0/0.05 | inventory |
| checkbox | Rev | — | inventory |
| submit | ● | — | inventory |
| submit | 8 | — | inventory |
| submit | 12 | — | inventory |
| submit | 13 | — | inventory |
| submit | 14 | — | inventory |
| submit | 15 | — | inventory |
| submit | 16 | — | inventory |
| submit | [W] "Can You Feel It" | — | inventory |
| button | Choose Sample 2 sound | — | inventory |
| submit | 1 | — | inventory |
| submit | [E] "Let's Groove!" | — | inventory |
| button | Choose Sample 3 sound | — | inventory |
| submit | [R] "Work It!" | — | inventory |
| button | Choose Sample 4 sound | — | inventory |
| button | Tutorial: Samples and performance pads | — | inventory |

### Chords

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| chordProg | Progression Basic Channel Dub (Cm9 - Fm9 - Cm9 - Gm9) Classic Deep House (Cm9 - Ab | — | inventory |
| chordVoice | Voicing Dub Techno Filter Stab Warm Juno-106 Pad Deep House Electric Keys | — | inventory |
| button | Choose Chord sound | — | inventory |
| chordCut | Adjusts filter cutoff for chord stabs. | 250/3800/1 | 1250 to 1251 |
| chordDec | Adjusts chord stab envelope decay. | 0.12/0.85/0.03 | 0.33 to 0.36 |
| chordVol | Adjusts level of chord stabs. | 0/130/1 | 75 to 76 |
| chordMute | M | — | inventory |
| chordSolo | S | — | inventory |
| submit | ♫ | — | inventory |

### Keys

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| kmEnabled | Active | — | inventory |
| kmAddBtn | + Add Key Binding | — | inventory |
| kmLoadDefaultsBtn | Load Performance Preset | — | inventory |
| kmClearBtn | Clear All | — | inventory |
| submit | [ Space ] | — | inventory |
| select-one | Transport: Play / Stop Tab: 1. Drum Grooves Tab: 2. 303 & Funk Bass Tab: 3. Multi- | — | inventory |
| submit | Remove | — | inventory |
| submit | [ Q ] | — | inventory |
| submit | [ W ] | — | inventory |
| submit | [ E ] | — | inventory |
| submit | [ R ] | — | inventory |
| submit | [ A ] | — | inventory |
| submit | [ S ] | — | inventory |
| submit | [ D ] | — | inventory |
| submit | [ F ] | — | inventory |
| submit | [ M ] | — | inventory |
| submit | [ ↑ ] | — | inventory |
| submit | [ ↓ ] | — | inventory |
| submit | [ ← ] | — | inventory |
| submit | [ → ] | — | inventory |
| submit | [ Z ] | — | inventory |
| submit | [ X ] | — | inventory |
| button | Tutorial: MIDI and keyboard controllers | — | inventory |

### Pads

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| jpEditModeBtn | Customize Pads | — | inventory |
| jpResetBtn | Reset Grid | — | inventory |
| submit | VOX PAD 1 [Q] Sample / Vocal 1 | — | inventory |
| submit | VOX PAD 2 [W] Sample / Vocal 2 | — | inventory |
| submit | VOX PAD 3 [E] Sample / Vocal 3 | — | inventory |
| submit | VOX PAD 4 [R] Sample / Vocal 4 | — | inventory |
| submit | HOLD: LP WASH Momentary Low-Pass | — | inventory |
| submit | HOLD: HP RISER Momentary High-Pass | — | inventory |
| submit | HOLD: ACID SCREAM Max Cutoff + Res | — | inventory |
| submit | HOLD: DUB THROW Momentary Echo Surge | — | inventory |
| submit | DROP / MUTE KICK Breakdown Toggle | — | inventory |
| submit | MUTE CLOSED HAT Strip Groove | — | inventory |
| submit | MUTE 303 BASS Drums & Chords Only | — | inventory |
| submit | MUTATE 303 RIFF New Acid Variation | — | inventory |
| submit | SCENE A (BASE) Queue Pattern A | — | inventory |
| submit | SCENE B (LIFT) Queue Pattern B | — | inventory |
| submit | SCENE C (BREAK) Queue Pattern C | — | inventory |
| submit | SCENE D (PEAK) Queue Pattern D | — | inventory |

### Mixer

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| busDrumVol | Adjusts level of this mixer bus. | 0/130/1 | 100 to 101 |
| busBassVol | Adjusts level of this mixer bus. | 0/130/1 | 100 to 101 |
| busPolyVol | Adjusts level of this mixer bus. | 0/130/1 | 100 to 101 |
| masterLimiterOn | Master Safety Limiter | — | inventory |
| mixKickMute | Mute Kick | — | inventory |
| mixKickSolo | Solo Kick | — | inventory |
| mixKickLevel | Kick Level | 0/130/1 | 100 to 101 |
| mixKickPan | Kick Pan | -100/100/1 | 0 to 1 |
| mixKickLow | Kick Low EQ | -9/9/1 | 0 to 1 |
| mixKickHigh | Kick High EQ | -9/9/1 | 0 to 1 |
| mixSnareMute | Mute Snare / clap | — | inventory |
| mixSnareSolo | Solo Snare / clap | — | inventory |
| mixSnareLevel | Snare / clap Level | 0/130/1 | 100 to 101 |
| mixSnarePan | Snare / clap Pan | -100/100/1 | 0 to 1 |
| mixSnareLow | Snare / clap Low EQ | -9/9/1 | 0 to 1 |
| mixSnareHigh | Snare / clap High EQ | -9/9/1 | 0 to 1 |
| mixChMute | Mute Closed hat | — | inventory |
| mixChSolo | Solo Closed hat | — | inventory |
| mixChLevel | Closed hat Level | 0/130/1 | 100 to 101 |
| mixChPan | Closed hat Pan | -100/100/1 | 0 to 1 |
| mixChLow | Closed hat Low EQ | -9/9/1 | 0 to 1 |
| mixChHigh | Closed hat High EQ | -9/9/1 | 0 to 1 |
| mixOhMute | Mute Open hat | — | inventory |
| mixOhSolo | Solo Open hat | — | inventory |
| mixOhLevel | Open hat Level | 0/130/1 | 100 to 101 |
| mixOhPan | Open hat Pan | -100/100/1 | 0 to 1 |
| mixOhLow | Open hat Low EQ | -9/9/1 | 0 to 1 |
| mixOhHigh | Open hat High EQ | -9/9/1 | 0 to 1 |
| mixPercMute | Mute Percussion | — | inventory |
| mixPercSolo | Solo Percussion | — | inventory |
| mixPercLevel | Percussion Level | 0/130/1 | 100 to 101 |
| mixPercPan | Percussion Pan | -100/100/1 | 0 to 1 |
| mixPercLow | Percussion Low EQ | -9/9/1 | 0 to 1 |
| mixPercHigh | Percussion High EQ | -9/9/1 | 0 to 1 |
| mixBassMute | Mute 303 / Bass | — | inventory |
| mixBassSolo | Solo 303 / Bass | — | inventory |
| mixBassLevel | 303 / Bass Level | 0/130/1 | 100 to 101 |
| mixBassPan | 303 / Bass Pan | -100/100/1 | 0 to 1 |
| mixBassLow | 303 / Bass Low EQ | -9/9/1 | 0 to 1 |
| mixBassHigh | 303 / Bass High EQ | -9/9/1 | 0 to 1 |
| mixPoly1Mute | Mute Poly 1 | — | inventory |
| mixPoly1Solo | Solo Poly 1 | — | inventory |
| mixPoly1Level | Poly 1 Level | 0/130/1 | 100 to 101 |
| mixPoly1Pan | Poly 1 Pan | -100/100/1 | 0 to 1 |
| mixPoly1Low | Poly 1 Low EQ | -9/9/1 | 0 to 1 |
| mixPoly1High | Poly 1 High EQ | -9/9/1 | 0 to 1 |
| mixPoly2Mute | Mute Poly 2 | — | inventory |
| mixPoly2Solo | Solo Poly 2 | — | inventory |
| mixPoly2Level | Poly 2 Level | 0/130/1 | 100 to 101 |
| mixPoly2Pan | Poly 2 Pan | -100/100/1 | 0 to 1 |
| mixPoly2Low | Poly 2 Low EQ | -9/9/1 | 0 to 1 |
| mixPoly2High | Poly 2 High EQ | -9/9/1 | 0 to 1 |
| mixPoly3Mute | Mute Poly 3 | — | inventory |
| mixPoly3Solo | Solo Poly 3 | — | inventory |
| mixPoly3Level | Poly 3 Level | 0/130/1 | 100 to 101 |
| mixPoly3Pan | Poly 3 Pan | -100/100/1 | 0 to 1 |
| mixPoly3Low | Poly 3 Low EQ | -9/9/1 | 0 to 1 |
| mixPoly3High | Poly 3 High EQ | -9/9/1 | 0 to 1 |
| mixPolyOtherMute | Mute Poly / other | — | inventory |
| mixPolyOtherSolo | Solo Poly / other | — | inventory |
| mixPolyOtherLevel | Poly / other Level | 0/130/1 | 100 to 101 |
| mixPolyOtherPan | Poly / other Pan | -100/100/1 | 0 to 1 |
| mixPolyOtherLow | Poly / other Low EQ | -9/9/1 | 0 to 1 |
| mixPolyOtherHigh | Poly / other High EQ | -9/9/1 | 0 to 1 |
| button | Tutorial: Individual mixer and master | — | inventory |
| djFilterKnob | Center is bypass; left is low-pass and right is high-pass. | -100/100/1 | 0 to 1 |
| djFilterReset | Center | — | inventory |
| submit | 1/4 | — | inventory |
| submit | 1/8 | — | inventory |
| submit | 1/16 | — | inventory |
| submit | 1/32 | — | inventory |
| scDepth | Adjusts the existing sidechain ducking amount. | 0/100/1 | 45 to 46 |
| scRelease | Release Tight (140ms) French House (240ms) Deep Dub (380ms) | — | inventory |
| button | Tutorial: Dub delay and sidechain | — | inventory |
| snapSceneA | Capture current knob positions as Scene A (Left) | — | inventory |
| macroCrossfader | Smoothly morphs 303 Cutoff, Resonance, Drive, Dub Echo, Sidechain, Chord Cutoff, a | 0/100/1 | 0 to 1 |
| snapSceneB | Capture current knob positions as Scene B (Right) | — | inventory |
| morphRavePreset | Auto-configure Scene A = Deep/Closed and Scene B = Screaming Acid Peak | — | inventory |
| button | Tutorial: Tape, granular and macro effects | — | inventory |
| eqLowGain | Adjusts master low-shelf equalization. | -12/12/0.5 | 1.5 to 2 |
| eqMidFreq | Chooses frequency of the master mid EQ. | 250/4000/10 | 1100 to 1110 |
| eqMidGain | Adjusts gain of the master mid EQ. | -12/12/0.5 | 0 to 0.5 |
| eqMidQ | Adjusts width of the master mid EQ. | 0.5/6.0/0.1 | 1.4 to 1.5 |
| eqHighGain | Adjusts master high-shelf equalization. | -12/12/0.5 | 1 to 1.5 |
| eqResetBtn | Flat EQ | — | inventory |
| limCeiling | Adjusts the existing master limiter threshold. | -12/0/0.5 | -1 to -0.5 |
| tapeOn | Tape & Vinyl | — | inventory |
| tapeWow | Adjusts the tape effect modulation. | 0/100/1 | 30 to 31 |
| tapeVinyl | Adjusts the existing vinyl effect level. | 0/100/1 | 25 to 26 |
| granular-freeze-btn | FREEZE CLOUD | — | inventory |
| gran-mix | Adjusts the balance of the existing granular effect. | 0/100/1 | 0 to 1 |
| gran-size | Adjusts the grain size control. | 5/100/1 | 55 to 56 |
| gran-shimmer | Adjusts the existing shimmer effect control. | 0/100/1 | 42 to 43 |
| gran-tone | Adjusts the granular effect tone cutoff. | 600/9500/100 | 4200 to 4300 |
| button | 1 BAR | — | inventory |
| button | 1/2 BAR | — | inventory |
| button | 1/4 BEAT | — | inventory |
| button | 1-BAR LOOP Grab & Repeat | — | inventory |
| button | HALF-SPEED (0.5x) -1 Oct Chopped | — | inventory |
| button | REVERSE Backspin Buffer | — | inventory |
| button | TAPE BRAKE Spin-Down Halt | — | inventory |
| button | Tutorial: Looper and turntable | — | inventory |
| xy-macro-select | Assign X/Y Macro Targets | — | inventory |
| xy-hold-btn | Hold position on release | — | inventory |
| xy-rec-btn | Record 2-Bar XY Motion | — | inventory |
| xy-play-btn | LOOP: OFF | — | inventory |
| xy-clr-btn | CLR | — | inventory |
| button | 0s | — | inventory |
| button | 2s | — | inventory |
| button | 4s | — | inventory |
| button | 8s | — | inventory |
| setlist-name-input | setlist-input | — | inventory |
| setlist-save-btn | + SNAPSHOT | — | inventory |
| setlist-export-btn | Download Setlist JSON | — | inventory |

### Workbench

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| button | 1 · Import | — | inventory |
| button | 2 · Inspect | — | inventory |
| button | 3 · Compare | — | inventory |
| button | 4 · Drum Blocks | — | inventory |
| SUMMARY | Import Song · original audio transport | — | inventory |
| button | Tutorial: Import existing source material | — | inventory |
| ga-one-source-kind | Source type Mixed song (not isolated drums) Existing isolated drum stem | — | inventory |
| ga-one-file | Local WAV / MP3 | — | inventory |
| ga-one-auth | I own this selected recording or have permission to inspect, edit and play it. | — | inventory |
| ga-one-clear | Clear / cancel source | — | inventory |
| ga-import-mix | Instrumental mix (master) | — | inventory |
| ga-import-drums | Drums (drum group) | — | inventory |
| ga-import-bass | Bass (bass channel) | — | inventory |
| ga-import-harmony | Harmony (poly channel) | — | inventory |
| ga-import-authorized | I own these recordings or have permission to use them. | — | inventory |
| ga-import-instrumental | These are instrumental/no-vocals sources; I understand vocals are not removed auto | — | inventory |
| ga-import-load | Confirm & load into Play | — | inventory |
| ga-import-exit | Cancel / clear / return to Studio | — | inventory |
| ga-import-chapter | Playback start chapter | — | inventory |

### Learn

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| midiConnectBtn | Connect MIDI | — | inventory |
| midiInSel | In None | — | inventory |
| midiOutSel | Out None | — | inventory |
| midiClockOut | Clock Out | — | inventory |
| midiNotesOut | Notes Out | — | inventory |
| mpkPresetBtn | Activate Akai MPK Mini Mk2 factory mapping (Knobs K1-K8, Pads Bank A/B, Joystick X | — | inventory |
| midiLearnBtn | Click MIDI Learn, click any slider/knob in the app, then twist a knob on your MIDI | — | inventory |
| select-one | Choose a learning path | — | inventory |
| button | Locate control: Transport | — | inventory |
| button | BPM | — | inventory |
| button | Volume | — | inventory |
| button | Mute | — | inventory |
| button | Mark reviewed | — | inventory |
| button | Previous lesson | — | inventory |
| button | Next lesson | — | inventory |
| button | Reset progress | — | inventory |
| ga-library-title | Load Sample Library · local folder | — | inventory |
| SUMMARY | Portable Project JSON | — | inventory |

### Project

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| v5-slot | Local checkpoint slot | — | inventory |
| v5-store | Save checkpoint | — | inventory |
| v5-preview | Review checkpoint | — | inventory |
| ga-project-save | Save portable project JSON | — | inventory |
| ga-project-file | Open portable JSON (up to 2 MiB) | — | inventory |
| ga-project-validate | Validate / preview project | — | inventory |
| ga-project-replace-ok | Replace supported current project, scenes, arranger and setlist; clear local sourc | — | inventory |
| ga-project-load | Replace with validated project | — | inventory |
| v5-refresh | Check lanes | — | inventory |

### Library

| Control | UI description | Min / max / step | Check |
|---|---|---|---|
| ga-library-folder | Local sample folder | — | inventory |
| ga-library-files | Or choose multiple individual files (if your browser does not support folder selec | — | inventory |
| ga-library-authorized | I own these files or have permission to use them; I will assign only confirmed sho | — | inventory |
| ga-library-index | Index selected files | — | inventory |
| ga-library-clear | Clear library / revoke assigned sources | — | inventory |
| ga-library-export | Export aggregate counts only | — | inventory |
| ga-library-query | Search local names / folders | — | inventory |
| ga-library-category | Category All categories kick snare/clap closed hat open hat cymbal rim/percussion  | — | inventory |
| ga-library-eligible | Show metadata-eligible only | — | inventory |
| ga-library-lane | Assign selection to Kick Snare / clap Closed hat Open hat Rim / Perc Polymeter 1 P | — | inventory |
| ga-library-previous | Previous | — | inventory |
| ga-library-next | Next | — | inventory |
| ga-library-reference | Reference clip | — | inventory |
| ga-library-reference-ok | I own this reference clip or have permission to inspect it locally. | — | inventory |
| ga-library-reference-kind | Reference type (your description) Isolated drum clip Isolated bass / 303 clip Mixe | — | inventory |
| ga-library-match | Match local shortlist (up to 8) | — | inventory |
| ga-library-match-cancel | Cancel comparison | — | inventory |
