"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../AppContext";
import { buildSlides, drawFrame, slidePhotos, totalDur, H, W, type Slide } from "@/canvas/video";
import { dayOf } from "@/data/days";
import { getSharedGozoVideo, gozo, gozoMediaElements, getImg, iconImg, releaseSharedGozoVideos } from "@/lib/media";
import { giftWatchKey, hasWatchedGift, missingActivities, retoPhotos, winner } from "@/lib/rules";
import { getCloudGozoVideos, getCloudRoomGift } from "@/lib/cloud";
import type { RoomGift, SharedGozoVideo, VideoDedication } from "@/lib/state";
import { includeMediaInRecording, SFX, setMusicLevel, startMusic, startRecordingAudio, stopMusic, stopRecordingAudio } from "@/lib/sound";
import { copyText } from "@/lib/clipboard";

export default function VideoView() {
  const { s, get, update, toast, go, celebrate } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const recordingRef = useRef(false);
  const eng = useRef({ vt: 0, playing: false, raf: 0, last: 0, lastSlide: -1, slides: [] as Slide[], total: 1, still: false });
  const [label, setLabel] = useState("Reproducir");
  const [still, setStill] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [gift, setGift] = useState<RoomGift | null>(null);
  const [giftError, setGiftError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gozoVideos, setGozoVideos] = useState<SharedGozoVideo[]>([]);
  const [mediaReady, setMediaReady] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const membersReady = !s.cloudReady || s.cloudMembers.some((member) => member.user_id === s.cloudMemberId);
  const videoState = useMemo(() => gift && !gift.missing.length && s.cloudReady
    ? { ...s, cloudAnswers: gift.answers || [], recapTallies: gift.tallies || {} }
    : s, [s, gift]);
  const videoStateRef = useRef(videoState);
  videoStateRef.current = videoState;
  const dedications = useMemo<VideoDedication[]>(() => gift?.dedication
    ? [{ recipient_id: s.cloudMemberId || "local", recipient_name: s.name, message: gift.dedication }]
    : [], [gift?.dedication, s.cloudMemberId, s.name]);

  useEffect(() => {
    if (!s.cloudReady || !s.cloudRoomId) return;
    let active = true;
    setGift(null);
    setGiftError(false);
    void getCloudRoomGift(s.cloudRoomId).then((result) => { if (active) setGift(result); })
      .catch(() => { if (active) setGiftError(true); });
    return () => { active = false; };
  }, [s.cloudReady, s.cloudRoomId, attempt]);

  useEffect(() => {
    if (!s.cloudReady || !gift || gift.missing.length || !membersReady) { setGozoVideos([]); return; }
    let active = true;
    setMediaReady(false);
    setMediaError(false);
    void getCloudGozoVideos(gift.answers || [], s.cloudMembers).then((rows) => {
      if (!active) return;
      setMediaReady(true);
      setGozoVideos((current) => {
        const same = current.length === rows.length && current.every((item, index) => {
          const next = rows[index];
          return item.memberId === next?.memberId && item.name === next?.name && item.url === next?.url;
        });
        return same ? current : rows;
      });
    }).catch((error: unknown) => {
      if (active) {
        setMediaError(true);
        toast(error instanceof Error ? `No se pudieron cargar los gozos: ${error.message}` : "No se pudieron cargar los gozos.");
      }
    });
    return () => { active = false; };
  }, [s.cloudReady, gift, s.cloudMembers, membersReady, toast]);

  const renderRef = useRef<() => void>(() => undefined);
  const redraw = useCallback(() => {
    const e = eng.current;
    if (e.playing) return;
    renderRef.current();
    if (e.still && canvasRef.current) try { setStill(canvasRef.current.toDataURL("image/jpeg", 0.92)); } catch { /* lienzo no exportable */ }
  }, []);

  const render = useCallback(() => {
    const c = canvasRef.current, x = c?.getContext("2d"), e = eng.current;
    if (!c || !x || !e.slides.length) return;
    const { i, acc, slide } = drawFrame(x, videoStateRef.current, e.slides, e.vt, e.playing, redraw);
    if (e.playing && i !== e.lastSlide) {
      e.lastSlide = i;
      if (slide.cartel) SFX.done(); else if (slide.hola) SFX.zas(); else SFX.pop();
    }
    const videoItem = slide.photo?.vid ? slide.photo : null;
    const media = videoItem ? (videoItem.src ? getSharedGozoVideo(videoItem.src, redraw) : gozo.el) : null;
    const gozoNow = e.playing && !!media;
    setMusicLevel(gozoNow ? 0.08 : 0.5);
    if (recordingRef.current && media) includeMediaInRecording(media);
    gozoMediaElements().forEach((item) => { if (item !== media && !item.paused) item.pause(); });
    const el = media;
    if (el) {
      if (gozoNow && el.paused) {
        try { el.currentTime = Math.max(0, e.vt - acc - 0.3); } catch { /* aún cargando */ }
        el.muted = false;
        el.play().catch(() => { el.muted = true; el.play().catch(() => undefined); });
      } else if (!gozoNow && !el.paused) el.pause();
    }
  }, [redraw]);
  useEffect(() => { renderRef.current = render; }, [render]);

  const syncLabel = () => setLabel(recordingRef.current ? "Grabando el video…" : eng.current.playing ? "Pausar" : eng.current.vt >= eng.current.total - 0.05 ? "Ver otra vez" : "Reproducir");
  const endStill = () => {
    eng.current.still = true;
    try { setStill(canvasRef.current!.toDataURL("image/jpeg", 0.92)); } catch { setStill(null); }
  };
  const tick = (now: number) => {
    const e = eng.current;
    if (!e.playing) return;
    e.vt += (now - e.last) / 1000;
    e.last = now;
    if (e.vt >= e.total) {
      e.vt = e.total; e.playing = false; stopMusic(); render(); endStill(); syncLabel();
      if (!recordingRef.current && !hasWatchedGift(get())) {
        update((draft) => { draft.watchedGiftFor = giftWatchKey(draft); });
      }
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      return;
    }
    render();
    e.raf = requestAnimationFrame(tick);
  };
  const play = () => {
    const e = eng.current;
    if (e.vt >= e.total - 0.05) e.vt = 0;
    e.playing = true; e.lastSlide = -1; e.last = performance.now(); e.still = false;
    setStill(null);
    startMusic();
    syncLabel();
    cancelAnimationFrame(e.raf);
    e.raf = requestAnimationFrame(tick);
  };
  const pause = () => {
    const e = eng.current;
    e.playing = false; stopMusic(); cancelAnimationFrame(e.raf); render(); syncLabel();
  };
  const toggle = () => (eng.current.playing ? pause() : play());

  const showPoster = () => {
    const e = eng.current;
    e.playing = false; cancelAnimationFrame(e.raf); stopMusic(); e.vt = e.total;
    render(); endStill(); syncLabel();
  };
  const downloadPoster = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    showPoster();
    canvas.toBlob((blob) => {
      if (!blob) { toast("No se pudo preparar el póster para descargar."); return; }
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = "la-vecindad-poster-final.jpg"; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("Póster descargado");
    }, "image/jpeg", 0.94);
  };

  const downloadVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || !("captureStream" in canvas) || typeof MediaRecorder === "undefined") {
      toast("Este navegador no permite descargar el video. Puedes descargar el póster final.");
      return;
    }
    try {
      showPoster();
      const canvasStream = canvas.captureStream(30);
      streamsRef.current = [canvasStream];
      const audioStream = startRecordingAudio();
      if (audioStream) streamsRef.current.push(audioStream);
      gozoMediaElements().forEach(includeMediaInRecording);
      const tracks = [...canvasStream.getVideoTracks(), ...(audioStream?.getAudioTracks() || [])];
      const stream = new MediaStream(tracks);
      const formats = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
      const mimeType = formats.find((format) => MediaRecorder.isTypeSupported(format));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        stopMusic(); stopRecordingAudio();
        streamsRef.current.forEach((item) => item.getTracks().forEach((track) => track.stop()));
        streamsRef.current = [];
        recorderRef.current = null; recordingRef.current = false; setRecording(false); syncLabel();
        if (!chunks.length) { toast("No se pudo preparar el video para descargar."); return; }
        const type = recorder.mimeType || "video/webm", ext = type.includes("mp4") ? "mp4" : "webm";
        const url = URL.createObjectURL(new Blob(chunks, { type })), link = document.createElement("a");
        link.href = url; link.download = `la-vecindad-video.${ext}`; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast(`Video descargado en formato ${ext.toUpperCase()}`);
      };
      recorderRef.current = recorder;
      recordingRef.current = true; setRecording(true);
      recorder.start(250);
      play();
    } catch {
      recordingRef.current = false; setRecording(false); stopMusic(); stopRecordingAudio();
      streamsRef.current.forEach((item) => item.getTracks().forEach((track) => track.stop())); streamsRef.current = [];
      recorderRef.current = null;
      toast("No se pudo iniciar la descarga del video en este navegador.");
    }
  };

  useEffect(() => {
    const e = eng.current;
    if (e.playing) return;
    const previousTime = e.vt;
    e.slides = buildSlides(videoState, dedications, gozoVideos);
    e.total = totalDur(e.slides);
    e.vt = Math.min(previousTime, e.total);
    slidePhotos(s, e.slides).forEach((p) => getImg(p.src!, redraw));
    [...e.slides.flatMap((sl) => [sl.photo, ...(sl.photos || [])]), ...retoPhotos(s)].forEach((p) => {
      if (p && !p.src && p.day) iconImg(dayOf(p.day).ic, "#FFFDF6", "#FFC918", redraw);
    });
    e.still = false;
    setStill(null);
    syncLabel();
    const fonts = document.fonts?.ready ?? Promise.resolve();
    fonts.then(() => { if (!eng.current.playing) render(); });
  }, [s, videoState, dedications, gozoVideos, render, redraw]);

  useEffect(() => {
    if (s.cloudReady && (!gift || gift.missing.length || !mediaReady)) return;
    if (!s.cloudReady && missingActivities(s).length) return;
    if (sessionStorage.getItem("vecindad:autoplay-video") !== "1") return;
    sessionStorage.removeItem("vecindad:autoplay-video");
    play();
  }, [play, s, gift, mediaReady]);

  useEffect(() => () => {
    const e = eng.current;
    e.playing = false; cancelAnimationFrame(e.raf); stopMusic(); stopRecordingAudio(); gozoMediaElements().forEach((item) => item.pause()); releaseSharedGozoVideos();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamsRef.current.forEach((item) => item.getTracks().forEach((track) => track.stop()));
  }, []);

  const missing = s.cloudReady ? gift?.missing : missingActivities(s);
  if (giftError && s.cloudReady) return <section className="video-page"><p>No pudimos cargar tu regalo.</p><button className="btn" onClick={() => setAttempt((n) => n + 1)}>Intentar de nuevo</button></section>;
  if (!missing) return <section className="video-page"><p role="status">Preparando tu regalo…</p></section>;
  if (missing.length) return <section className="video-page"><p>Primero termina tus dinámicas diarias.</p><button className="btn" onClick={() => { go("calendario"); celebrate(dayOf(24)); }}>Revisar mis pendientes</button></section>;
  if (s.cloudReady && mediaError) return <section className="video-page"><p>No pudimos cargar los videos del gozo.</p><button className="btn" onClick={() => setAttempt((n) => n + 1)}>Intentar de nuevo</button></section>;
  if (s.cloudReady && (!membersReady || !mediaReady)) return <section className="video-page"><p role="status">Preparando los videos del gozo…</p></section>;
  const encounterDate = winner(videoState);
  const caption = `Este diciembre revivimos la magia de La Vecindad${encounterDate == null ? "" : ` y nos vemos el ${encounterDate} de diciembre`}. ¡Mira nuestro video! 🎄❤️`;
  const beginAgain = () => { eng.current.vt = 0; play(); };

  return (
    <section className="video-page">
      <header className="video-heading">
        <span className="video-kicker">ADVIENTO ENTRE AMIGAS · 2026</span>
        <h1>El videíto del encuentro</h1>
        <p>Un resumen de lo que compartieron en La Vecindad.</p>
      </header>

      <div className="video-layout">
        <div className="video-main">
          <div className={`frame video-frame${eng.current.playing ? " is-playing" : ""}`}>
            <canvas ref={canvasRef} width={W} height={H} role="img" aria-label="Video resumen de la sala" hidden={!!still} onClick={toggle} />
            {still && <img src={still} alt="Póster final del video de La Vecindad" />}
            <button className="video-play" type="button" aria-label={still ? "Reproducir video" : label} onClick={toggle} disabled={recording}>
              {eng.current.playing ? <span aria-hidden="true">Ⅱ</span> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>}
            </button>
          </div>
          <div className="video-controls">
            <button className="btn alt" type="button" onClick={beginAgain} disabled={recording}>Ver de nuevo</button>
            <button className="btn alt" type="button" onClick={showPoster} disabled={recording}>Ir al cartel final</button>
          </div>
          <div className="video-downloads">
            <button className="btn" type="button" onClick={downloadVideo} disabled={recording || eng.current.playing}>{recording ? "Preparando video…" : "Descargar video"}</button>
            <button className="btn alt" type="button" onClick={downloadPoster} disabled={recording}>Descargar póster final</button>
          </div>
          <p className="video-format-note">El video se descarga como archivo MP4 o WebM, según lo que admita tu navegador. El póster se descarga como imagen JPG.</p>
        </div>

        <div className="video-share">
          <h2>¿Cómo compartirlo?</h2>
          <ol className="share-steps">
            <li><span>1</span><b>Descarga</b><small>el video o el póster</small></li>
            <li><span>2</span><b>Copia el texto</b><small>para acompañarlo</small></li>
            <li><span>3</span><b>Abre WhatsApp</b><small>y elige el grupo</small></li>
            <li><span>4</span><b>¡Envíalo!</b><small>para revivir el recuerdo</small></li>
          </ol>
          <div className="video-caption">
            <h3>Mensaje para enviar</h3>
            <p>{caption}</p>
          </div>
          <div className="video-share-actions">
            <button className="btn" type="button" onClick={() => copyText(caption, toast)}>Copiar texto</button>
            <a className="btn video-whatsapp" href={"https://wa.me/?text=" + encodeURIComponent(caption)} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
          </div>
        </div>
      </div>
    </section>
  );
}
