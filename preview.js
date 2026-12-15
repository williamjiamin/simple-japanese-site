// Five static examples for the public website, not the app's lesson data or scheduler.
(() => {
  // A normalised, supplied reading only. Do not invent pitch from spelling.
  function moras(reading) {
    const kana = reading.normalize('NFKC');
    if (!/^[ぁ-ゖァ-ヺー]{1,96}$/u.test(kana) || kana.startsWith('ー')) return [];
    const beats = [];
    for (const letter of kana) {
      if (/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/u.test(letter)) {
        const last = beats[beats.length - 1];
        if (!last || last.length > 1 || /[っッんンー]/u.test(last)) return [];
        beats[beats.length - 1] += letter;
      } else {
        beats.push(letter);
      }
    }
    return beats;
  }

  // Match the lookup pill: a hollow end denotes the following particle.
  // Only a stated accent or explicit annotation licenses that extra position.
  function mapBeats(reading, label, following) {
    const beats = moras(reading);
    if (!beats.length) return null;
    const count = beats.length;
    const number = label.match(/\[(\d+)\]$/);
    if (number) {
      const drop = Number(number[1]);
      if (drop > count) return null;
      const levels = [...beats, 'particle'].map((_, i) =>
        (drop === 1 ? i === 0 : i > 0 && (!drop || i < drop)) ? 'H' : 'L');
      return { beats, levels, unplaced: '' };
    }
    const source = label.match(/^Pitch: ([LH]+)$/)?.[1];
    if (!source || source.length < count || source.length > count + 1) return null;
    const levels = Array.from(source.slice(0, count));
    if (following === 'H' || following === 'L') levels.push(following);
    // A surplus authored level need not be a particle. Keep it outside the word.
    return { beats, levels, unplaced: source.slice(count) };
  }

  const svgNode = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  function drawBeats(svg, map, small = false) {
    const { beats, levels, unplaced } = map;
    const step = 200 / levels.length;
    const y = level => level === 'H' ? (small ? 8 : 4) : (small ? 34 : 18);
    const elbow = Math.min(step * .22, small ? 11 : 6);
    let d = 'M0 ' + y(levels[0]);
    const path = svgNode('path');
    svg.replaceChildren(path);
    const cues = levels.map((level, i) => {
      const next = i === beats.length;
      if (i && levels[i - 1] !== level) {
        const x = step * i;
        d += ' H' + (x - elbow) + ' L' + (x + elbow) + ' ' + y(level);
      }
      const dot = svgNode('circle');
      dot.setAttribute('cx', String((i + .5) * step));
      dot.setAttribute('cy', String(y(level)));
      dot.setAttribute('r', small ? '6' : '3.8');
      dot.setAttribute('fill', next ? 'var(--beat-well, #273e66)' : 'currentColor');
      svg.append(dot);
      return (next ? 'particle' : beats[i]) + (level === 'H' ? ' high' : ' low');
    });
    path.setAttribute('d', d + ' H200');
    const explanation = cues.join(' · ') + (unplaced ? ' · extra ' + unplaced + ' unverified' : '');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', explanation);
    return explanation;
  }

  if (document.querySelector('.cards-main')) {
    document.querySelectorAll('.study-card').forEach(card => {
      const badge = card.querySelector('.pitch-badge');
      const reading = card.querySelector('.card-word rt')?.textContent.trim();
      if (!badge || !reading) return;
      const map = mapBeats(reading, badge.textContent.trim(), badge.dataset.following);
      if (!map) return;
      const svg = svgNode('svg');
      svg.setAttribute('viewBox', '0 0 200 42');
      const explanation = drawBeats(svg, map, true);
      badge.prepend(svg);
      const details = document.createElement('details');
      details.className = 'mora-breakdown';
      const summary = document.createElement('summary');
      summary.textContent = map.beats.length + ' morae' + (map.unplaced ? ' · check extra beat' : '');
      const key = document.createElement('p');
      key.textContent = explanation;
      // Fixed two-row key. Reading and levels stay aligned without revealing
      // a guessed particle or reflowing the grid on keyboard focus or hover.
      const strip = document.createElement('span');
      strip.className = 'beat-strip';
      strip.setAttribute('aria-hidden', 'true');
      map.levels.forEach((level, i) => {
        const cell = document.createElement('span');
        const kana = document.createElement('b');
        kana.lang = 'ja';
        kana.textContent = map.beats[i] ?? '○';
        const pitch = document.createElement('small');
        pitch.textContent = level;
        cell.append(kana, pitch);
        strip.append(cell);
      });
      summary.append(strip);
      details.append(summary, key);
      card.querySelector('.card-word').after(details);
    });
    return;
  }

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
    const sample = samples[queue[0]];
    const map = mapBeats(sample.kana, sample.accent);
    if (map) {
      drawBeats(chart, map);
      let key = chart.parentElement.querySelector('.mora-key');
      if (!key) {
        key = document.createElement('small');
        key.className = 'mora-key';
        chart.after(key);
      }
      key.textContent = map.beats.join(' · ') + '  /  ' + map.beats.length + ' morae · ○ particle';
    }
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
    const sample = samples[i];
    const map = mapBeats(sample.kana, sample.accent);
    if (map) {
      const spark = svgNode('svg');
      spark.setAttribute('viewBox', '0 0 200 42');
      spark.setAttribute('focusable', 'false');
      const description = drawBeats(spark, map, true);
      button.append(spark);
      button.setAttribute('aria-label', 'N' + (5 - i) + ' · ' +
        button.querySelector('span').textContent + ' · ' + sample.word + ' · ' + description);
    }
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
