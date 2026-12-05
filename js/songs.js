/* Finger Dance — morceaux chiptune originaux.
 * Mélodies : 16 jetons par mesure (doubles-croches).
 *   "A4" = note, "-" = tenue, "." = silence.
 * Batterie : k = grosse caisse, s = caisse claire, h = charleston fermé,
 *   o = charleston ouvert, c = crash ; jetons combinables ("ks").
 */
(function () {
  const FD = window.FD;
  const REST = '. . . . . . . . . . . . . . . .';

  FD.SONGS = [
    {
      id: 'pixel-pulse',
      title: 'PIXEL PULSE',
      artist: 'Les Huit Bits',
      bpm: 128,
      color: '#29c8ff',
      leadWave: 'p25',
      preview: 'A',
      drums: {
        intro: 'k . h . k . h . k . h . k . h .',
        four: 'k . h . ks . h . k . h . ks . h h',
        groove: 'k . h h s . h h k k h h s . h h',
        brk: 'k . . . . . . . s . . . . . k .',
        fill: 'k . s . s . s s s . s s s s s s',
        end: 'kc . . . . . . . . . . . . . . .',
      },
      sections: {
        intro: { chords: ['Am', 'F', 'C', 'G'], bass: 'hold', arp: 'chip', drums: 'intro', fill: true },
        A: {
          chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'Am'],
          bass: 'octave', arp: 'up16', drums: 'four', crash: true, fill: true,
          melody: [
            'A4 - - . C5 - E5 - D5 - C5 - B4 - A4 -',
            'C5 - - - A4 - - . F4 - A4 - C5 - D5 -',
            'E5 - - . G5 - E5 - D5 - C5 - D5 - E5 -',
            'D5 - - - - - B4 - G4 - - - . . . .',
            'A4 - - . C5 - E5 - A5 - G5 - E5 - C5 -',
            'F5 - - - E5 - C5 - A4 - C5 - F5 - E5 -',
            'D5 - G5 - - . F5 - E5 - D5 - B4 - D5 -',
            'C5 - B4 - A4 - - - - - - - . . . .',
          ],
        },
        B: {
          chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'E', 'E'],
          bass: 'pump', arp: 'chip', drums: 'groove', crash: true, fill: true, double: true,
          melody: [
            'A5 - - - G5 - F5 - - - E5 - F5 - G5 -',
            'G5 - - - F5 - D5 - - - B4 - D5 - F5 -',
            'E5 - - - D5 - B4 - G4 - B4 - E5 - G5 -',
            'A5 - - - - - E5 - C5 - - - A4 - - -',
            'A5 - - - C6 - A5 - G5 - F5 - G5 - A5 -',
            'B5 - - - G5 - D5 - G5 - B5 - D6 - B5 -',
            'G#5 - - - E5 - B4 - G#4 - B4 - E5 - G#5 -',
            'B5 - - - - - - - G#5 - E5 - D5 - B4 -',
          ],
        },
        brk: { chords: ['Am', 'Am', 'F', 'G'], bass: 'drive', arp: 'pad', drums: 'brk', crash: true, fill: true },
        outro: {
          chords: ['Am', 'F', 'G', 'Am'],
          bass: 'octave', arp: 'up16', drums: 'four', crash: true, end: true,
          melody: [
            'A4 - - - C5 - - - E5 - - - A5 - - -',
            'F5 - - - E5 - - - C5 - - - A4 - - -',
            'B4 - - - D5 - - - G5 - - - B5 - - -',
            'A5 - - - - - - - - - - - . . . .',
          ],
        },
      },
      order: ['intro', 'A', 'B', 'brk', 'A', 'B', 'outro'],
    },

    {
      id: 'turbo-disco',
      title: 'TURBO DISCO 8000',
      artist: 'Les Huit Bits',
      bpm: 150,
      color: '#ffd23c',
      leadWave: 'p50',
      preview: 'A',
      drums: {
        intro: 'k . h . k . h . k . h . k . h h',
        four: 'k . o . ks . o . k . o . ks . o .',
        groove: 'k h o h ks h o h k h o h ks h o h',
        brk: 'k . . . s . . . k . k . s . . .',
        fill: 'ks . s . s s . s s . s s s s s s',
        end: 'kc . . . . . . . . . . . . . . .',
      },
      sections: {
        intro: { chords: ['C', 'Am', 'F', 'G'], bass: 'pump', arp: 'chip', drums: 'intro', fill: true },
        A: {
          chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'],
          bass: 'octave', arp: 'updown8', drums: 'four', crash: true, fill: true,
          melody: [
            'E5 - G5 - . G5 . G5 A5 - G5 - E5 - C5 -',
            'E5 - - . D5 - C5 - A4 - C5 - D5 - E5 -',
            'F5 - A5 - . A5 . A5 C6 - A5 - F5 - C5 -',
            'D5 - - - B4 - D5 - G5 - - - . . . .',
            'E5 - G5 - . G5 . G5 C6 - B5 - A5 - G5 -',
            'A5 - E5 - . E5 . C5 E5 - - - A5 - - -',
            'F5 - - . E5 - F5 - G5 - - . A5 - B5 -',
            'C6 - - - B5 - G5 - D5 - - - . . . .',
          ],
        },
        B: {
          chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
          bass: 'drive', arp: 'up16', drums: 'groove', crash: true, fill: true,
          melody: [
            'C6 - - . A5 - - . F5 - - . A5 - C6 -',
            'D6 - - . B5 - - . G5 - - . B5 - D6 -',
            'E6 - - - D6 - B5 - G5 - E5 - G5 - B5 -',
            'C6 - - - B5 - A5 - E5 - - - . . . .',
            'A5 - C6 - F6 - E6 - D6 - C6 - A5 - C6 -',
            'B5 - D6 - G6 - F6 - E6 - D6 - B5 - D6 -',
            'E6 - - - - - - - G6 - - - E6 - - -',
            'C6 - - - - - - - . . . . . . . .',
          ],
        },
        brk: { chords: ['Am', 'F', 'Am', 'G'], bass: 'pump', arp: 'chip', drums: 'brk', crash: true, fill: true },
        outro: {
          chords: ['F', 'G', 'C', 'C'],
          bass: 'octave', arp: 'updown8', drums: 'four', crash: true, end: true,
          melody: [
            'A5 - - - G5 - - - F5 - - - A5 - - -',
            'B5 - - - D6 - - - B5 - - - G5 - - -',
            'C6 - - - - - - - - - - - - - - -',
            REST,
          ],
        },
      },
      order: ['intro', 'A', 'B', 'brk', 'A', 'B', 'outro'],
    },

    {
      id: 'coeur-hyper-ondes',
      title: 'CŒUR HYPER-ONDES',
      artist: 'Les Huit Bits',
      bpm: 172,
      color: '#ff4d8d',
      leadWave: 'p25',
      preview: 'B',
      drums: {
        intro: 'k . h . k . h . k . h . k . h .',
        brkbeat: 'k . h . s . h k . k h . s . h .',
        groove: 'k h h h s h h k h k h h s h h h',
        brk: 'k . . . . . . . s . . . . . . .',
        fill: 's s s . s s s . s . s . s s s s',
        end: 'kc . . . . . . . . . . . . . . .',
      },
      sections: {
        intro: { chords: ['Dm', 'Bb', 'C', 'A'], bass: 'gallop', arp: 'chip', drums: 'intro', fill: true },
        A: {
          chords: ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'C', 'Dm'],
          bass: 'gallop', arp: 'up16', drums: 'brkbeat', crash: true, fill: true,
          melody: [
            'D5 - A4 - D5 - F5 - E5 - D5 - A4 - D5 -',
            'F5 - - - D5 - Bb4 - D5 - F5 - Bb5 - A5 -',
            'G5 - - - E5 - C5 - E5 - G5 - C6 - Bb5 -',
            'A5 - - - - - E5 - C#5 - - - A4 - - -',
            'D5 - F5 - A5 - D6 - C6 - A5 - F5 - A5 -',
            'Bb5 - - - A5 - F5 - D5 - F5 - Bb5 - D6 -',
            'C6 - - - Bb5 - G5 - E5 - G5 - C6 - E6 -',
            'D6 - - - - - - - D5 - - - . . . .',
          ],
        },
        B: {
          chords: ['Bb', 'C', 'Dm', 'Dm', 'Bb', 'C', 'A', 'A'],
          bass: 'octave', arp: 'chip', drums: 'groove', crash: true, fill: true, double: true,
          melody: [
            'F5 - - . F5 - G5 - . G5 - . A5 - - -',
            'G5 - - . G5 - A5 - . A5 - . Bb5 - - -',
            'A5 - - - D6 - - - C6 - A5 - F5 - A5 -',
            'D5 - - - - - - - . . . . . . . .',
            'D6 - - . D6 - C6 - . Bb5 - . A5 - - -',
            'E6 - - . E6 - D6 - . C6 - . Bb5 - - -',
            'C#6 - - - A5 - E5 - C#5 - E5 - A5 - C#6 -',
            'E6 - - - - - - - . . . . . . . .',
          ],
        },
        brk: { chords: ['Dm', 'Dm', 'Bb', 'A'], bass: 'hold', arp: 'up16', drums: 'brk', crash: true, fill: true },
        outro: {
          chords: ['Dm', 'Bb', 'A', 'Dm'],
          bass: 'gallop', arp: 'up16', drums: 'brkbeat', crash: true, end: true,
          melody: [
            'D5 - F5 - A5 - D6 - - - . . . . . .',
            'Bb5 - - - F5 - - - D5 - - - F5 - - -',
            'E5 - - - A5 - - - C#6 - - - E6 - - -',
            'D6 - - - - - - - - - - - - - - -',
          ],
        },
      },
      order: ['intro', 'A', 'B', 'brk', 'A', 'B', 'outro'],
    },
  ];
})();
