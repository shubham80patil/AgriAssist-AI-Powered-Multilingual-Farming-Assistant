import { useState, useEffect, useRef } from "react";
import {
  SendHorizonal,
  Sparkles,
  Mic,
  Square,
  Trash2,
  ChevronRight,
  Droplets,
  Sprout,
  NotebookPen,
  BookOpen,
  Volume2,
  AudioLines,
} from "lucide-react";
import Markdown from "react-markdown";
import { api, Language, Spin, Art } from "./common";

const prompts = {
  en: [
    "How can I help with your farm?",
    "Ask about your crops, water or nutrients…",
    "How should I manage irrigation?",
    "What nutrients have I applied?",
    "Summarise my recent farm activity.",
  ],
  hi: [
    "मैं आपकी खेती में कैसे मदद करूँ?",
    "फसल, पानी या खाद के बारे में पूछें…",
    "सिंचाई कैसे करूँ?",
    "मैंने कौन सी खाद डाली है?",
    "मेरे खेत की हाल की गतिविधियाँ बताएं।",
  ],
  kn: [
    "ನಿಮ್ಮ ಕೃಷಿಗೆ ಹೇಗೆ ನೆರವಾಗಲಿ?",
    "ಬೆಳೆ, ನೀರು ಅಥವಾ ಗೊಬ್ಬರದ ಬಗ್ಗೆ ಕೇಳಿ…",
    "ನೀರಾವರಿ ಹೇಗೆ ಮಾಡಬೇಕು?",
    "ನಾನು ಯಾವ ಗೊಬ್ಬರ ಹಾಕಿದ್ದೇನೆ?",
    "ನನ್ನ ಇತ್ತೀಚಿನ ಕೃಷಿ ಚಟುವಟಿಕೆಗಳನ್ನು ತಿಳಿಸಿ.",
  ],
};
const seconds = (ms) => (ms / 1000).toFixed(2) + " s";
const safeMarkdown = {
  allowedElements: [
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "em",
    "h2",
    "h3",
    "br",
    "code",
    "blockquote",
  ],
  unwrapDisallowed: true,
};
function Turn({ turn }) {
  const { nlu, references, answer, error, baseline } = turn;
  const illustration = [...nlu.entities, ...references.map((r) => r.crop)].find(
    (n) => ["maize", "tomato", "paddy", "ragi"].includes(n),
  );
  function read() {
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(answer.replace(/[*#]/g, ""));
    speech.lang = turn.language + "-IN";
    speechSynthesis.speak(speech);
  }
  return (
    <article>
      <div className="bubble">{turn.question}</div>
      <div className="reply">
        <div className="row">
          <img src="/brand.svg" width="31" alt="" />
          <strong>AgriAssist</strong>
          {answer && window.speechSynthesis && (
            <button className="icon" aria-label="Read aloud" onClick={read}>
              <Volume2 size={17} />
            </button>
          )}
        </div>
        {error && (
          <div role="alert">{error} Your question is ready to retry.</div>
        )}
        {illustration && answer && <Art name={illustration} />}
        {answer && <Markdown {...safeMarkdown}>{answer}</Markdown>}
        <details>
          <summary>
            <BookOpen size={16} />
            How this answer was prepared · {references.length} sources
            <ChevronRight size={15} />
          </summary>
          <div className="explain">
            <p>
              {turn.crops} crops · {turn.records} log entries · Farm profile
            </p>
            <p>Cleaned query · {nlu.normalized}</p>
            <p>
              {nlu.error ||
                "IndicBERT v2 · " +
                  nlu.prediction +
                  " · cosine similarity " +
                  nlu.similarity}
              {nlu.nearest_example && (
                <>
                  <br />
                  Closest example · {nlu.nearest_example}
                </>
              )}
              <br />
              Final intent · {nlu.intent}
              <br />
              Matched entities · {nlu.entities.join(", ") || "None"}
            </p>
            <strong>Retrieved references</strong>
            {!references.length && <p>No matching reference found.</p>}
            {references.map((r) => (
              <div className="source" key={r.id}>
                <b>
                  {r.id} · {r.title}
                </b>
                <p>{r.text}</p>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {r.source}
                  </a>
                ) : (
                  r.source
                )}
              </div>
            ))}
            <p>
              Analysis and retrieval · {seconds(turn.prep)}
              <br />
              {turn.model}{" "}
              {answer && (
                <>
                  · {seconds(turn.ms)} · {turn.tokens} tokens
                  <br />
                  Combined time · {seconds(turn.ms + turn.prep)}
                </>
              )}
            </p>
          </div>
        </details>
        {baseline && (
          <details open>
            <summary>
              Gemini alone with farm context
              <ChevronRight size={15} />
            </summary>
            {baseline.error || (
              <>
                <Markdown {...safeMarkdown}>{baseline.answer}</Markdown>
                <small>
                  {seconds(baseline.ms)} · {baseline.tokens} tokens
                </small>
              </>
            )}
          </details>
        )}
      </div>
    </article>
  );
}

// Produce mono, 16 kHz signed PCM in the browser. The server receives no media container.
async function asPCM(blob) {
  const ctx = new AudioContext();
  try {
    const source = await ctx.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(
      1,
      Math.min(480000, Math.ceil(source.duration * 16000)),
      16000,
    );
    const track = offline.createBufferSource();
    track.buffer = source;
    track.connect(offline.destination);
    track.start();
    const data = (await offline.startRendering()).getChannelData(0);
    return Int16Array.from(data, (n) => Math.max(-1, Math.min(1, n)) * 32767)
      .buffer;
  } finally {
    ctx.close();
  }
}

export default function Assistant({ user, setUser }) {
  const { farm, history, speech } = user;
  const [lang, setLang] = useState(farm.language),
    [draft, write] = useState(""),
    [compare, test] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(""),
    [pending, ask] = useState(""),
    [source, setSource] = useState("");
  const recorder = useRef(),
    end = useRef(),
    timer = useRef(),
    input = useRef(),
    active = useRef(true);
  const t = prompts[lang];
  useEffect(
    () => () => {
      active.current = false;
      clearTimeout(timer.current);
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.stream.getTracks().forEach((track) => track.stop());
      }
      window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    if (pending) end.current?.scrollIntoView({ block: "end" });
    else if (history.length)
      end.current?.previousElementSibling?.scrollIntoView({ block: "start" });
  }, [pending, history]);
  async function record() {
    fail("");
    if (busy === "recording") {
      recorder.current.stop();
      return;
    }
    if (!speech[lang]) {
      fail(
        "Install the local speech model with python install_models.py " + lang,
      );
      return;
    }
    wait("starting");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mic = new MediaRecorder(stream),
        chunks = [];
      recorder.current = mic;
      mic.ondataavailable = (e) => chunks.push(e.data);
      mic.onstop = async () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((track) => track.stop());
        wait("transcribing");
        try {
          const pcm = await asPCM(new Blob(chunks, { type: mic.mimeType }));
          const result = await api("speech?lang=" + lang, pcm);
          write((d) => (d + " " + result.text).trim().slice(0, 2000));
          setSource(result.model + " · Check the transcript before sending.");
        } catch (e) {
          fail(e.message);
        } finally {
          wait("");
          input.current?.focus();
        }
      };
      mic.start();
      wait("recording");
      timer.current = setTimeout(() => {
        if (mic.state === "recording") mic.stop();
      }, 29000);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      fail("Allow microphone access in your browser on localhost or HTTPS.");
      wait("");
    }
  }
  async function send(e) {
    e.preventDefault();
    if (busy || !draft.trim()) return;
    fail("");
    wait("asking");
    ask(draft);
    write("");
    setSource("");
    try {
      const turn = await api("ask", {
        question: draft,
        language: lang,
        compare,
      });
      setUser((u) =>
        u && u.email === user.email
          ? { ...u, history: [...u.history, turn] }
          : u,
      );
      if (turn.error) write(draft);
    } catch (e) {
      fail(e.message);
      write(draft);
    } finally {
      wait("");
      ask("");
    }
  }
  async function clear() {
    if (!confirm("Delete this conversation from your account?")) return;
    try {
      await api("history", undefined, "DELETE");
      setUser((u) => ({ ...u, history: [] }));
      window.speechSynthesis?.cancel();
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <section className="conversation">
      <div className="between chatbar">
        <Language {...{ lang, setLang }} disabled={!!busy} />
        <label
          className="check"
          title="Sends a second Gemini request with the same farm context, without retrieval or IndicBERT."
        >
          <input
            type="checkbox"
            checked={compare}
            disabled={!!busy}
            onChange={(e) => test(e.target.checked)}
          />
          Compare Gemini alone
        </label>
        <button
          className="icon"
          aria-label="Clear conversation"
          title="Clear conversation"
          disabled={!!busy || !history.length}
          onClick={clear}
        >
          <Trash2 size={18} />
        </button>
      </div>
      <div className="thread">
        <div>
          {!history.length && !pending && (
            <div className="intro">
              <span className="badge">
                <Sparkles size={30} />
              </span>
              <h1>{t[0]}</h1>
              <p>
                {farm.location} ·{" "}
                {farm.crops.map((c) => c.name).join(", ") || "No crops yet"}
              </p>
              {[Droplets, Sprout, NotebookPen].map((Icon, i) => (
                <button
                  className="outline"
                  key={i}
                  onClick={() => {
                    write(t[i + 2]);
                    input.current.focus();
                  }}
                >
                  <Icon size={18} />
                  {t[i + 2]}
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
          )}
          {history.map((turn, i) => (
            <Turn key={i} turn={turn} />
          ))}
          {pending && (
            <>
              <div className="bubble">{pending}</div>
              <div className="row">
                <Spin />
                {compare
                  ? "Preparing both answers…"
                  : "Checking your farm records…"}
              </div>
            </>
          )}
          <div ref={end} />
        </div>
      </div>
      <form className="composer" onSubmit={send}>
        {error && <div role="alert">{error}</div>}
        {busy === "recording" ? (
          <small className="danger">
            <AudioLines size={16} /> Listening · Tap stop when finished
          </small>
        ) : (
          <small>
            {busy === "transcribing"
              ? "Transcribing with " + speech[lang] + "…"
              : source || speech[lang]}
          </small>
        )}
        <div className="input">
          <textarea
            ref={input}
            placeholder={t[1]}
            value={draft}
            disabled={!!busy}
            rows={2}
            maxLength={2000}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              )
                send(e);
            }}
          />
          <button
            type="button"
            aria-label={
              busy === "recording" ? "Stop recording" : "Record voice"
            }
            className={"icon " + (busy === "recording" ? "danger" : "")}
            disabled={!!busy && busy !== "recording"}
            onClick={record}
          >
            {busy === "recording" ? <Square /> : <Mic />}
          </button>
          <button
            className="primary"
            aria-label="Send"
            disabled={!!busy || !draft.trim()}
          >
            {busy === "asking" ? <Spin /> : <SendHorizonal size={20} />}
          </button>
        </div>
        <small>
          Gemini receives your question, farm details and recent chat.
          {compare ? " Comparison uses two requests." : ""} Verify treatments
          locally.
        </small>
      </form>
    </section>
  );
}
