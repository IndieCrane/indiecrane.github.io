(() => {
  if(document.querySelector(".music-player"))return;
  const base = new URL("../", document.currentScript.src);
  const tracks = window.indiePixelData?.tracks ?? [];
  const player = document.createElement("aside");
  player.className = "music-player";
  player.innerHTML = `
    <section class="music-panel" id="music-panel" aria-labelledby="music-trigger">
      <p class="music-empty"></p>
      <div class="music-content" hidden>
        <div class="track-information">
          <img class="track-cover" alt="" hidden>
          <div><strong class="track-title"></strong><p class="track-artist"></p></div>
        </div>
        <input class="track-progress" type="range" min="0" max="0" value="0" step="0.1" disabled>
        <div class="track-times"><span>0:00</span><span>0:00</span></div>
        <div class="music-controls">
          <button type="button" class="previous-track">⏮</button>
          <button type="button" class="play-track">▶</button>
          <button type="button" class="next-track">⏭</button>
          <button type="button" class="shuffle-tracks" aria-pressed="false"></button>
          <button type="button" class="loop-tracks" aria-pressed="false"></button>
          <button type="button" class="toggle-lyrics" aria-pressed="true"></button>
        </div>
        <label class="track-volume"><span></span><input type="range" min="0" max="1" value="0.65" step="0.05"></label>
        <p class="music-status" role="status" hidden></p>
        <details class="music-playlist"><summary></summary><ol></ol></details>
      </div>
    </section>
    <button type="button" class="music-trigger" id="music-trigger" aria-expanded="true" aria-controls="music-panel"></button>
    <audio preload="none"></audio>`;
  const lyrics = document.createElement("div");
  lyrics.className = "lyrics-strip";
  lyrics.innerHTML = "<span></span><span></span>";
  lyrics.hidden = true;
  document.body.append(lyrics, player);

  const get = selector => player.querySelector(selector);
  const audio = get("audio");
  const panel = get(".music-panel");
  const trigger = get(".music-trigger");
  const progress = get(".track-progress");
  const cover = get(".track-cover");
  const title = get(".track-title");
  const artist = get(".track-artist");
  const status = get(".music-status");
  const playlist = get("ol");
  const playButton = get(".play-track");
  const shuffleButton = get(".shuffle-tracks");
  const loopButton = get(".loop-tracks");
  const lyricsButton = get(".toggle-lyrics");
  const [elapsed, total] = get(".track-times").children;
  const [primaryLyric, translatedLyric] = lyrics.children;
  const read = (zh, en) => document.documentElement.lang === "en" ? en : zh;

  let current = tracks.length ? Math.floor(Math.random()*tracks.length) : 0;
  let order = tracks.map((_, index) => index);
  let shuffle = false;
  let loop = false;
  let scrubbing = false;
  let showLyrics = true;
  let cues = [];

  function updatePlayButton() {
    const label = audio.paused ? read("播放", "Play") : read("暂停", "Pause");
    playButton.textContent = audio.paused ? "▶" : "⏸";
    playButton.setAttribute("aria-label", label);
    playButton.title = label;
  }

  function translatePlayer() {
    trigger.textContent = read("♫ 音乐", "♫ Music");
    get(".music-empty").textContent = read("歌单待添加。", "The playlist is empty.");
    get(".track-volume span").textContent = read("音量", "Volume");
    for (const [selector, label] of [
      [".previous-track", read("上一首", "Previous track")],
      [".next-track", read("下一首", "Next track")],
      [".track-progress", read("播放进度", "Playback position")],
    ]) {
      const control = get(selector);
      control.setAttribute("aria-label", label);
      control.title = label;
    }
    shuffleButton.textContent = read("随机", "Shuffle");
    loopButton.textContent = read("列表循环", "Repeat playlist");
    lyricsButton.textContent = read("歌词", "Lyrics");
    playlist.setAttribute("aria-label", read("歌单", "Playlist"));
    get(".music-playlist summary").textContent = read("歌单", "Playlist");
    status.textContent = read("这首歌暂时无法播放。", "This track could not be played.");
    updatePlayButton();
  }

  function timeLabel(seconds) {
    const time = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
    return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`;
  }

  function updateProgress() {
    progress.disabled = !Number.isFinite(audio.duration);
    progress.max = progress.disabled ? 0 : audio.duration;
    if (!scrubbing && !audio.seeking) {
      progress.value = audio.currentTime;
      elapsed.textContent = timeLabel(audio.currentTime);
    }
    total.textContent = timeLabel(audio.duration);
  }

  function updateLyrics() {
    const cue = cues.findLast(line => line.time <= audio.currentTime);
    primaryLyric.textContent = cue?.text ?? tracks[current]?.title ?? "";
    translatedLyric.textContent = cue?.translation ?? "";
    lyrics.hidden = !showLyrics;
  }

  function play() {
    status.hidden = true;
    audio.play().catch(error => {
      if (error.name !== "AbortError") status.hidden = false;
    });
  }

  function selectTrack(index, autoplay=true) {
    const track = tracks[index];
    scrubbing = false;
    current = index;
    title.textContent = track.title;
    artist.textContent = track.artist;
    cover.hidden = !track.cover;
    if (track.cover) cover.src = new URL(track.cover, base);
    else cover.removeAttribute("src");
    playlist.querySelector('[aria-current="true"]')?.removeAttribute("aria-current");
    playlist.children[index].firstElementChild.setAttribute("aria-current", "true");
    cues = (track.lyrics ?? []).slice().sort((first, second) => first.time - second.time);
    audio.src = new URL(track.src, base);
    updateLyrics();
    if(autoplay)play();
  }

  function moveTrack(offset, automatic = false) {
    let position = order.indexOf(current) + offset;
    if(shuffle&&position>=order.length){
      const previous=current;setMode("shuffle");
      order=order.filter(x=>x!==previous);order.push(previous);position=0;
    }
    if (automatic && position === order.length && !loop && !shuffle) {
      updatePlayButton();
      updateLyrics();
      return;
    }
    selectTrack(order[(position + order.length) % order.length]);
  }

  function switchPanel(open) {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    try {
      localStorage.setItem("crane-player-expanded", String(open));
    } catch { /* The panel still works when browser storage is unavailable. */ }
  }

  try {
    const saved = localStorage.getItem("crane-player-expanded");
    if (saved === "true" || saved === "false") {
      panel.hidden = saved === "false";
      trigger.setAttribute("aria-expanded", saved);
    }
  } catch { /* Keep the initial state if storage is unavailable. */ }

  trigger.addEventListener("click", () => switchPanel(panel.hidden));
  player.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) {
      switchPanel(false);
      trigger.focus();
    }
  });
  document.addEventListener("site:language", translatePlayer);
  translatePlayer();

  if (!tracks.length) {
    get(".music-content").hidden = false;
    title.textContent = read("歌单待添加", "Playlist to be added");
    artist.textContent = read("等待音频文件", "Awaiting audio files");
    for (const control of player.querySelectorAll(".music-content button, .music-content input")) control.disabled = true;
    return;
  }

  get(".music-empty").hidden = true;
  get(".music-content").hidden = false;
  title.textContent = tracks[current].title;
  artist.textContent = tracks[current].artist;
  if (tracks[current].cover) { cover.src = new URL(tracks[current].cover, base); cover.hidden = false; }
  audio.volume = Number(get(".track-volume input").value);
  cues = (tracks[current].lyrics ?? []).slice().sort((first, second) => first.time - second.time);
  updateLyrics();

  for (const [index, track] of tracks.entries()) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${track.title} — ${track.artist}`;
    button.addEventListener("click", () => selectTrack(index));
    item.append(button);
    playlist.append(item);
  }

  playButton.addEventListener("click", () => {
    if (!audio.hasAttribute("src")) selectTrack(current);
    else if (audio.paused) play();
    else audio.pause();
  });
  get(".previous-track").addEventListener("click", () => moveTrack(-1));
  get(".next-track").addEventListener("click", () => moveTrack(1));
  function setMode(mode) {
    shuffle = mode === "shuffle";
    loop = mode === "loop";
    loopButton.setAttribute("aria-pressed", String(loop));
    shuffleButton.setAttribute("aria-pressed", String(shuffle));
    order = tracks.map((_, index) => index);
    if (shuffle) {
      order.splice(current, 1);
      for (let last = order.length - 1; last > 0; last--) {
        const next = Math.floor(Math.random() * (last + 1));
        [order[last], order[next]] = [order[next], order[last]];
      }
      order.unshift(current);
    }
  }
  setMode("shuffle");selectTrack(current,false);
  shuffleButton.addEventListener("click", () => setMode(shuffle ? "normal" : "shuffle"));
  loopButton.addEventListener("click", () => setMode(loop ? "normal" : "loop"));
  lyricsButton.addEventListener("click", () => {
    showLyrics = !showLyrics;
    lyricsButton.setAttribute("aria-pressed", String(showLyrics));
    updateLyrics();
  });
  progress.addEventListener("input", () => {
    scrubbing = true;
    elapsed.textContent = timeLabel(Number(progress.value));
  });
  progress.addEventListener("change", () => {
    scrubbing = false;
    const position = Number(progress.value);
    if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(position, audio.duration);
  });
  for (const event of ["pointercancel", "blur"]) progress.addEventListener(event, () => {
    scrubbing = false;
    updateProgress();
  });
  get(".track-volume input").addEventListener("input", event => { audio.volume = Number(event.target.value); });
  audio.addEventListener("ended", () => moveTrack(1, true));
  audio.addEventListener("error", () => { status.hidden = false; });
  for (const event of ["loadedmetadata", "timeupdate", "seeked", "emptied"]) {
    audio.addEventListener(event, () => {
      updateProgress();
      updateLyrics();
    });
  }
  for (const event of ["play", "pause"]) {
    audio.addEventListener(event, () => {
      updatePlayButton();
      updateLyrics();
    });
  }
  new ResizeObserver(() => {
    document.body.style.setProperty("--lyrics-height", `${lyrics.offsetHeight}px`);
  }).observe(lyrics);
})();
