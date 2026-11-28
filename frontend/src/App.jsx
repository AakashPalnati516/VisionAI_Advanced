
import { useEffect, useRef, useState } from "react";
import {
  Brain, ImagePlus, Camera, CameraOff, Mic, MicOff,
  Volume2, Play, Pause, Square, SkipBack, SkipForward,
  Send, Sparkles, LoaderCircle, Bot, User, Trash2, X,
  Upload, Eye, AlertCircle
} from "lucide-react";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";

export default function App() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);

  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);

  const [sentences, setSentences] = useState([]);
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [audioStatus, setAudioStatus] = useState("stopped");

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const recognitionRef = useRef(null);
  const audioSessionRef = useRef(0);
  const sentenceIndexRef = useRef(0);
  const sentencesRef = useRef([]);

  // Clean up camera and audio when leaving the page.
  useEffect(() => {
    return () => {
      audioSessionRef.current += 1;
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
      cameraStream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraStream]);

  // Attach the camera stream after the preview element is rendered.
  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraStream, cameraOpen]);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      setQuestion(transcript);
      setListening(false);

      if (transcript) {
        sendQuestion(transcript);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      setError(`Microphone error: ${event.error}`);
    };

    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;

    return () => recognition.stop();
  }, [file]);

  function stopAudio() {
    audioSessionRef.current += 1;
    window.speechSynthesis.cancel();
    setAudioStatus("stopped");
  }

  function speakFrom(index) {
    const text = sentencesRef.current;
    if (!text.length || index < 0 || index >= text.length) {
      stopAudio();
      return;
    }

    audioSessionRef.current += 1;
    const session = audioSessionRef.current;

    window.speechSynthesis.cancel();

    sentenceIndexRef.current = index;
    setSentenceIndex(index);
    setAudioStatus("playing");

    const utterance = new SpeechSynthesisUtterance(text[index]);
    utterance.lang = "en-IN";
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onend = () => {
      if (session !== audioSessionRef.current) return;

      const next = index + 1;
      if (next < text.length) {
        speakFrom(next);
      } else {
        setAudioStatus("stopped");
        setSentenceIndex(0);
      }
    };

    utterance.onerror = () => {
      if (session === audioSessionRef.current) {
        setAudioStatus("stopped");
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  function prepareAudio(text) {
    stopAudio();

    const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    const cleaned = parts.map((part) => part.trim()).filter(Boolean);

    sentencesRef.current = cleaned;
    setSentences(cleaned);
    setSentenceIndex(0);
    sentenceIndexRef.current = 0;
  }

  function playAudio() {
    if (!sentencesRef.current.length) return;

    if (audioStatus === "paused") {
      window.speechSynthesis.resume();
      setAudioStatus("playing");
      return;
    }

    speakFrom(sentenceIndex);
  }

  function pauseAudio() {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setAudioStatus("paused");
    }
  }

  function previousSentence() {
    if (!sentencesRef.current.length) return;
    speakFrom(Math.max(0, sentenceIndex - 1));
  }

  function nextSentence() {
    if (!sentencesRef.current.length) return;
    speakFrom(Math.min(sentencesRef.current.length - 1, sentenceIndex + 1));
  }

  function selectFile(selectedFile) {
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    stopAudio();
    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
    setMessages([]);
    setError("");
    setSentences([]);
    sentencesRef.current = [];
  }

  async function sendQuestion(questionText = question) {
    const prompt = questionText.trim();

    if (!file) {
      setError("Please upload an image or capture one using the webcam first.");
      return;
    }

    if (!prompt) {
      setError("Please enter or speak a question.");
      return;
    }

    setError("");
    setLoading(true);
    stopAudio();

    setMessages((previous) => [
      ...previous,
      { role: "user", text: prompt }
    ]);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("question", prompt);

      const response = await fetch(`${API_URL}/api/v2/analyze`, {
        method: "POST",
        body: formData
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Image analysis failed.");
      }

      const answer = result.answer || "The AI did not return an answer.";

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: answer,
          model: result.model,
          gpu: result.gpu
        }
      ]);

      prepareAudio(answer);
      setQuestion("");
    } catch (err) {
      setError(err.message || "Could not connect to the VisionAI backend.");
    } finally {
      setLoading(false);
    }
  }

  async function openCamera() {
    setError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not available. Use localhost or HTTPS in Chrome.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false
      });

      setCameraStream(stream);
      setCameraOpen(true);
    } catch (err) {
      setError(`Could not open webcam: ${err.message}`);
    }
  }

  function closeCamera() {
    cameraStream?.getTracks().forEach((track) => track.stop());
    setCameraStream(null);
    setCameraOpen(false);
  }

  function capturePhoto() {
    const video = videoRef.current;

    if (!video || !video.videoWidth) {
      setError("Camera is not ready yet. Please wait a moment.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Could not capture the webcam image.");
        return;
      }

      const capturedFile = new File(
        [blob],
        `webcam-${Date.now()}.jpg`,
        { type: "image/jpeg" }
      );

      selectFile(capturedFile);
      closeCamera();
    }, "image/jpeg", 0.92);
  }

  function toggleMicrophone() {
    if (!speechSupported) {
      setError("Speech recognition is not supported in this browser. Please use Chrome.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    setError("");

    try {
      recognitionRef.current?.start();
      setListening(true);
    } catch {
      setError("Could not start microphone. Please try again.");
      setListening(false);
    }
  }

  function clearConversation() {
    stopAudio();
    setMessages([]);
    setSentences([]);
    sentencesRef.current = [];
    setError("");
  }

  const latestAnswer = [...messages].reverse().find(
    (message) => message.role === "assistant"
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon"><Brain size={23} /></div>
          <div>
            <h1>VisionAI <span>2.0</span></h1>
            <p>Multimodal Vision Intelligence</p>
          </div>
        </div>

        <div className="system-status">
          <span className="status-dot" />
          AI SYSTEM
          <span className="status-divider">|</span>
          QWEN3-VL
        </div>
      </header>

      <main className="main-layout">
        <section className="intro">
          <div className="eyebrow"><Sparkles size={14} /> YOUR AI VISION ASSISTANT</div>
          <h2>See the world.<br /><span>Understand everything.</span></h2>
          <p>Upload an image, use your webcam, or ask questions with your voice.</p>
        </section>

        <div className="workspace">
          <section className="panel image-panel">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">01 / INPUT</span>
                <h3>Visual input</h3>
              </div>
              <Eye size={20} />
            </div>

            <div className={`image-preview ${preview ? "has-image" : ""}`}>
              {preview ? (
                <img src={preview} alt="Selected input" />
              ) : (
                <div className="empty-preview">
                  <div className="upload-symbol"><ImagePlus size={30} /></div>
                  <strong>No image selected</strong>
                  <span>Upload an image or capture from your camera</span>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => selectFile(event.target.files?.[0])}
            />

            <div className="input-actions">
              <button className="button button-primary" onClick={() => fileInputRef.current?.click()}>
                <Upload size={17} /> Upload image
              </button>
              <button className="button button-secondary" onClick={openCamera}>
                <Camera size={17} /> Open webcam
              </button>
            </div>

            {file && (
              <div className="selected-file">
                <ImagePlus size={15} />
                <span>{file.name}</span>
                <button onClick={() => {
                  setFile(null);
                  setPreview("");
                  setMessages([]);
                  setSentences([]);
                  sentencesRef.current = [];
                  stopAudio();
                }} aria-label="Remove image"><X size={16} /></button>
              </div>
            )}

            <div className="camera-note">
              <Camera size={15} />
              <span>Laptop webcam available now. ESP32 camera integration will be added later.</span>
            </div>
          </section>

          <section className="panel assistant-panel">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">02 / INTELLIGENCE</span>
                <h3>Ask VisionAI</h3>
              </div>
              <div className="model-chip"><span className="status-dot" /> Qwen3-VL</div>
            </div>

            <div className="conversation">
              {messages.length === 0 && (
                <div className="welcome-message">
                  <div className="bot-avatar"><Bot size={25} /></div>
                  <h4>How can I help you?</h4>
                  <p>Select an image and ask anything about its contents.</p>
                  <div className="suggestions">
                    <button onClick={() => setQuestion("Describe this image in detail.")}>Describe this image</button>
                    <button onClick={() => setQuestion("What objects can you identify?")}>Identify objects</button>
                    <button onClick={() => setQuestion("Explain what is happening in this image.")}>Explain the scene</button>
                  </div>
                </div>
              )}

              {messages.map((message, index) => (
                <div className={`message ${message.role}`} key={index}>
                  <div className="message-avatar">
                    {message.role === "assistant" ? <Bot size={17} /> : <User size={17} />}
                  </div>
                  <div className="message-content">
                    <span className="message-role">
                      {message.role === "assistant" ? "VISIONAI" : "YOU"}
                    </span>
                    <p>{message.text}</p>
                    {message.model && (
                      <span className="answer-model">{message.model}</span>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="loading-message">
                  <LoaderCircle className="spin" size={20} />
                  <span>VisionAI is analyzing your image...</span>
                </div>
              )}
            </div>

            <div className="question-area">
              <div className="question-input">
                <input
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendQuestion();
                    }
                  }}
                  placeholder="Ask a question about your image..."
                  disabled={loading}
                />

                <button
                  className={`icon-button mic-button ${listening ? "mic-active" : ""}`}
                  onClick={toggleMicrophone}
                  title={listening ? "Stop listening" : "Ask using microphone"}
                  disabled={loading}
                >
                  {listening ? <MicOff size={19} /> : <Mic size={19} />}
                </button>

                <button
                  className="send-button"
                  onClick={() => sendQuestion()}
                  disabled={loading || !question.trim()}
                  title="Send question"
                >
                  {loading ? <LoaderCircle className="spin" size={19} /> : <Send size={18} />}
                </button>
              </div>

              {listening && <p className="mic-status">Listening... Speak your question now.</p>}
              {!speechSupported && <p className="mic-status muted">Voice input requires a browser with speech recognition, such as Chrome.</p>}
              <p className="input-hint">Press Enter to send · Use the microphone to speak</p>
            </div>
          </section>
        </div>

        {error && (
          <div className="error-banner">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button onClick={() => setError("")}><X size={17} /></button>
          </div>
        )}

        {latestAnswer && sentences.length > 0 && (
          <section className="panel audio-panel">
            <div className="audio-heading">
              <div className="audio-icon"><Volume2 size={21} /></div>
              <div>
                <span className="section-kicker">03 / ACCESSIBILITY</span>
                <h3>Audio description</h3>
                <p>Listen to the AI response, one sentence at a time.</p>
              </div>
              <span className={`audio-state ${audioStatus}`}>
                {audioStatus === "playing" ? "PLAYING" : audioStatus === "paused" ? "PAUSED" : "READY"}
              </span>
            </div>

            <div className="audio-progress-row">
              <span>{sentences.length ? sentenceIndex + 1 : 0}</span>
              <input
                type="range"
                min="0"
                max={Math.max(0, sentences.length - 1)}
                value={Math.min(sentenceIndex, Math.max(0, sentences.length - 1))}
                onChange={(event) => speakFrom(Number(event.target.value))}
                disabled={!sentences.length}
              />
              <span>{sentences.length}</span>
            </div>

            <p className="audio-current">
              {sentences[sentenceIndex] || "Press play to hear the AI description."}
            </p>

            <div className="audio-controls">
              <button onClick={previousSentence} disabled={!sentences.length} title="Previous sentence">
                <SkipBack size={20} />
              </button>

              {audioStatus === "playing" ? (
                <button className="audio-play" onClick={pauseAudio} title="Pause">
                  <Pause size={21} />
                </button>
              ) : (
                <button className="audio-play" onClick={playAudio} title={audioStatus === "paused" ? "Resume" : "Play"}>
                  <Play size={21} />
                </button>
              )}

              <button onClick={nextSentence} disabled={!sentences.length} title="Next sentence">
                <SkipForward size={20} />
              </button>

              <button onClick={stopAudio} title="Stop audio">
                <Square size={18} />
              </button>
            </div>
          </section>
        )}

        <div className="bottom-actions">
          <div className="privacy-note">
            <Sparkles size={15} />
            <span>Powered by your local Qwen3-VL model</span>
          </div>
          <button className="clear-button" onClick={clearConversation} disabled={!messages.length}>
            <Trash2 size={15} /> Clear conversation
          </button>
        </div>
      </main>

      {cameraOpen && (
        <div className="camera-overlay">
          <div className="camera-dialog">
            <div className="camera-dialog-heading">
              <div>
                <h3><Camera size={19} /> Laptop webcam</h3>
                <p>Position the image in the camera frame and capture it.</p>
              </div>
              <button onClick={closeCamera} title="Close camera"><X size={21} /></button>
            </div>

            <video
              ref={videoRef}
              className="camera-video"
              autoPlay
              muted
              playsInline
            />

            <div className="camera-actions">
              <button className="button button-secondary" onClick={closeCamera}>
                <CameraOff size={17} /> Close camera
              </button>
              <button className="button button-primary" onClick={capturePhoto}>
                <Camera size={17} /> Capture image
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
