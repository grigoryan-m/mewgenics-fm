(function () {
  const linkForm = document.getElementById('link-form');
  const linkInput = document.getElementById('link-input');
  const statusText = document.getElementById('status-text');
  const onAirLed = document.getElementById('on-air');

  const powerBtn = document.getElementById('power-btn');
  const stopBtn = document.getElementById('stop-btn');
  const nextBtn = document.getElementById('next-btn');
  const volUpBtn = document.getElementById('vol-up');
  const volDownBtn = document.getElementById('vol-down');
  const volFill = document.getElementById('volume-fill');
  const volValue = document.getElementById('volume-value');

  const introAudio = document.getElementById('intro-audio');

  let player = null;
  let playerReady = false;
  let stationLoaded = false;
  let isBroadcasting = false;
  let currentVolume = 70;

  function setStatus(text) {
    statusText.textContent = text;
  }

  function setVolumeUI() {
    volFill.style.width = currentVolume + '%';
    volValue.textContent = currentVolume + '%';
  }

  function applyVolume() {
    setVolumeUI();
    introAudio.volume = currentVolume / 100;
    if (player && playerReady && player.setVolume) {
      player.setVolume(currentVolume);
    }
  }

  function changeVolume(delta) {
    currentVolume = Math.min(100, Math.max(0, currentVolume + delta));
    applyVolume();
  }

  function parseYouTubeInput(raw) {
    let value = (raw || '').trim();
    if (!value) return { videoId: null, listId: null };
    if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
    try {
      const u = new URL(value);
      let videoId = u.searchParams.get('v');
      const listId = u.searchParams.get('list');
      if (!videoId && /youtu\.be$/i.test(u.hostname)) {
        videoId = u.pathname.replace(/^\//, '').split('/')[0] || null;
      }
      if (!videoId && u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/embed/')[1] || null;
      }
      if (!videoId && u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.split('/shorts/')[1] || null;
      }
      return { videoId: videoId || null, listId: listId || null };
    } catch (e) {
      return { videoId: null, listId: null };
    }
  }

  function loadStation() {
    const { videoId, listId } = parseYouTubeInput(linkInput.value);
    if (!videoId && !listId) {
      setStatus('мяу? не поняла ссылку — вставь адрес видео или плейлиста YouTube');
      return false;
    }
    if (!playerReady) {
      setStatus('плеер ещё загружается, попробуй через секунду');
      return false;
    }
    if (listId) {
      player.cuePlaylist({ listType: 'playlist', list: listId });
    } else {
      player.cueVideoById(videoId);
    }
    stationLoaded = true;
    setStatus('настроилась на волну! жми лапку «Запустить» 🐾');
    return true;
  }

  function playIntroThen(callback) {
    setStatus('🎙️ ведущий-кот выходит в эфир...');
    introAudio.pause();
    introAudio.onended = null;

    fetch('/api/random-intro')
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setStatus('⚠️ ' + data.error);
          callback();
          return;
        }
        introAudio.src = data.url;
        introAudio.volume = currentVolume / 100;
        introAudio.onended = () => {
          setStatus('🎵 в эфире — песня!');
          callback();
        };
        introAudio.play().catch(() => {
          setStatus('⚠️ браузер не дал включить звук, ткни в радио ещё раз');
          callback();
        });
      })
      .catch(() => {
        setStatus('⚠️ не получилось загрузить вступление, играю песню так');
        callback();
      });
  }

  function startBroadcast() {
    if (isBroadcasting) return;
    if (!stationLoaded && !loadStation()) return;

    isBroadcasting = true;
    onAirLed.classList.add('lit');
    playIntroThen(() => {
      applyVolume();
      player.playVideo();
    });
  }

  function stopBroadcast() {
    isBroadcasting = false;
    introAudio.onended = null;
    introAudio.pause();
    if (player && playerReady && player.pauseVideo) player.pauseVideo();
    onAirLed.classList.remove('lit');
    setStatus('📻 радио выключено... нажми лапку, чтобы разбудить');
  }

  function nextTrack() {
    if (!stationLoaded || !isBroadcasting) return;
    introAudio.onended = null;
    introAudio.pause();
    if (player && player.pauseVideo) player.pauseVideo();
    playIntroThen(() => {
      applyVolume();
      player.nextVideo();
      player.playVideo();
    });
  }

  // ---------- YouTube IFrame API ----------
  window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player('yt-player', {
      height: '0',
      width: '0',
      playerVars: { autoplay: 0, controls: 0, disablekb: 1 },
      events: {
        onReady: function () {
          playerReady = true;
          player.setVolume(currentVolume);
        },
        onStateChange: function (e) {
          if (e.data === YT.PlayerState.ENDED && isBroadcasting) {
            nextTrack();
          }
        },
      },
    });
  };

  // ---------- wiring ----------
  linkForm.addEventListener('submit', function (e) {
    e.preventDefault();
    loadStation();
  });

  powerBtn.addEventListener('click', startBroadcast);
  stopBtn.addEventListener('click', stopBroadcast);
  nextBtn.addEventListener('click', nextTrack);
  volUpBtn.addEventListener('click', () => changeVolume(10));
  volDownBtn.addEventListener('click', () => changeVolume(-10));

  applyVolume();
})();
