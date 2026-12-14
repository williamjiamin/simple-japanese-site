// Five static examples for the public website, not the app's lesson data or scheduler.
(() => {
  const samples = [
    { word: '雨', kana: 'あめ', gloss: 'rain', accent: 'Atamadaka [1]', pitch: 'HL' },
    { word: '花見', kana: 'はなみ', gloss: 'cherry blossom viewing', accent: 'Odaka [3]', pitch: 'LHH' },
    { word: '木漏れ日', kana: 'こもれび', gloss: 'sunlight filtering through leaves', accent: 'Heiban [0]', pitch: 'LHHH' },
    { word: '夕暮れ', kana: 'ゆうぐれ', gloss: 'dusk', accent: 'Heiban [0]', pitch: 'LHHH' },
    { word: '吹雪', kana: 'ふぶき', gloss: 'a blizzard', accent: 'Atamadaka [1]', pitch: 'HLL' }
  ];
  const tracks = Array.from(document.querySelectorAll('#tracks button'));
  const rating = document.querySelector('#ratings');
  const toggle = document.querySelector('#furigana');
  const tones = document.querySelector('#tones');
  const chart = document.querySelector('.pattern svg');
  const ruby = document.querySelector('.word ruby');
  const status = document.querySelector('#deck-status');
  const queue = [2, 3, 4, 0, 1];
  const Audio = window.AudioContext || window.webkitAudioContext;
  let audio;
  let playing;

  function draw(pitch) {
    // One slot per mora. An odaka fall is on the following particle, not the word.
    const y = note => note === 'H' ? 4 : 18;
    let d = 'M0 ' + y(pitch[0]);
    for (let i = 1; i < pitch.length; i++) {
      if (pitch[i] === pitch[i - 1]) continue;
      const x = 200 * i / pitch.length;
      d += `H${x - 6} Q${x} ${y(pitch[i - 1])} ${x} 11 T${x + 6} ${y(pitch[i])}`;
    }
    chart.firstElementChild.setAttribute('d', d + ' H200');
    chart.setAttribute('aria-label', Array.from(pitch, p => p === 'H' ? 'high' : 'low').join(', '));
    // A stylised envelope for each tone, not a recording.
    const bars = Array.from({ length: 48 }, (_, i) => {
      const phase = (i + 0.5) * pitch.length / 48;
      const strength = pitch[Math.floor(phase)] === 'H' ? 13 : 9;
      const h = 1 + Math.round(Math.abs(Math.sin(phase * Math.PI)) * strength * (i % 2 ? 1 : 0.55));
      return `M${i * 5 + 2} ${15 - h}v${2 * h}`;
    });
    tones.querySelectorAll('svg:last-child path').forEach(p => p.setAttribute('d', bars.join('')));
  }

  function stop() {
    if (playing) {
      const { note, envelope } = playing;
      note.onended = null;
      note.stop();
      note.disconnect();
      envelope.disconnect();
      playing = null;
    }
    tones.classList.remove('playing');
    tones.setAttribute('aria-label', tones.title);
  }

  function show(message) {
    stop();
    const current = queue[0];
    const sample = samples[current];
    tracks.forEach((button, i) => button.setAttribute('aria-pressed', String(current === i)));
    status.textContent = `N${5 - current} · ${message}`;
    ruby.firstChild.textContent = sample.word;
    ruby.querySelector('rt').textContent = sample.kana;
    document.querySelector('.word p').textContent = sample.gloss;
    document.querySelector('.pattern b').textContent = sample.kana;
    document.querySelector('.pattern span').textContent = sample.accent;
    draw(sample.pitch);
  }

  tracks.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', () => {
      queue.unshift(queue.splice(queue.indexOf(i), 1)[0]);
      show('Sample card');
    });
  });
  toggle.hidden = rating.hidden = false;
  toggle.addEventListener('click', () => {
    const on = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(on));
    toggle.firstElementChild.textContent = on ? 'ON' : 'OFF';
    ruby.querySelector('rt').hidden = !on;
  });
  Array.from(rating.children).forEach((button, i) => {
    button.addEventListener('click', () => {
      const position = [0, 1, 3, 4][i];
      const previous = queue.shift();
      queue.splice(position, 0, previous);
      show(position ? 'Next sample' : 'Try again');
    });
  });

  // Local pitch cues only, started explicitly by the visitor. No speech service.
  tones.hidden = !Audio;
  tones.addEventListener('click', () => {
    if (playing) return stop();
    try {
      if (!audio) audio = new Audio();
      const context = audio;
      const pitch = samples[queue[0]].pitch;
      const note = context.createOscillator();
      const envelope = context.createGain();
      const start = context.currentTime + 0.03;
      const duration = 0.32;
      note.connect(envelope).connect(context.destination);
      Array.from(pitch).forEach((level, i) => {
        const t = start + i * duration;
        note.frequency.setValueAtTime(level === 'H' ? 330 : 247, t);
        envelope.gain.setValueAtTime(0, t);
        envelope.gain.linearRampToValueAtTime(0.075, t + 0.025);
        envelope.gain.linearRampToValueAtTime(0, t + duration - 0.01);
      });
      note.start(start);
      note.stop(start + duration * pitch.length);
      playing = { note, envelope };
      note.onended = stop;
      tones.style.setProperty('--duration', `${pitch.length * duration}s`);
      tones.classList.add('playing');
      tones.setAttribute('aria-label', 'Stop pitch tones');
      context.resume().catch(() => {
        if (playing?.note === note) {
          stop();
          status.textContent = 'Tones unavailable';
        }
      });
    } catch {
      stop();
      status.textContent = 'Tones unavailable';
    }
  });
  window.addEventListener('pagehide', stop);
  show('Sample card');
})();
