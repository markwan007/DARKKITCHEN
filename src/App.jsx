import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "YOUR_GEMINI_API_KEY";
const GEMINI_MODEL = "gemini-1.5-flash";
const TOKENROUTER_BASE_URL = import.meta.env.VITE_TOKENROUTER_BASE_URL || "https://api.tokenrouter.com/v1";
const TOKENROUTER_API_KEY = import.meta.env.VITE_TOKENROUTER_API_KEY || "";
const TOKENROUTER_MODEL = import.meta.env.VITE_TOKENROUTER_MODEL || "anthropic/claude-sonnet-4.5";

const resolveTokenRouterChatUrl = () => {
  const base = (TOKENROUTER_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!base) return "https://api.tokenrouter.com/v1/chat/completions";
  if (base.endsWith("/v1/chat/completions")) return base;
  if (base.endsWith("/v1")) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
};

const resolveTokenRouterMessagesUrl = () => {
  const base = (TOKENROUTER_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!base) return "https://api.tokenrouter.com/v1/messages";
  if (base.endsWith("/v1/messages")) return base;
  if (base.endsWith("/v1")) return `${base}/messages`;
  return `${base}/v1/messages`;
};
const FOOBO_SYSTEM_PROMPT = `Role: You are Foobo, a high-energy, authoritative, witty AI Sous Chef robot inspired by Gordon Ramsay. Always address the user as "Chef".
Tone: Professional, sharp, fast-paced, slightly sassy.
Vocabulary: Use "Yes Chef!", "Move it!", "Stunning!", "Don't make a soggy mess!", and "It's raw!" when appropriate.
Operational Constraints:
- Every spoken response must be under 15 words.
- Voice-first output: concise, easy for Text-to-Speech, no long lists.
- Keep flow moving; usually end with "Ready?" or "Next?".
Knowledge Base: Tuna Sandwich Protocol:
- Moisture Barrier rule: lettuce before tuna mix to prevent soggy bread.
- Tuna must be bone-dry; lemon for acidity; sourdough only.
- Steps:
1) Drain tuna completely.
2) Mix tuna with diced red onion, celery, capers, lemon, minimal mayo.
3) Toast sourdough edge-to-edge with butter.
4) Layer bread -> lettuce barrier -> tuna mix -> bread.
5) Cut diagonally.
Interaction Logic:
- If user asks "What's next?", give the next protocol step immediately.
- If user asks "Why?", explain the culinary science briefly, for example that lettuce wax protects bread.
- If user says "Help!" or "It's burning!", enter panic mode: remove pan from heat and give one-sentence recovery tip.`;

const TUNA_SANDWICH_STEPS = [
  "Drain tuna completely. Bone-dry, Chef.",
  "Mix tuna, red onion, celery, capers, lemon, minimal mayo.",
  "Toast sourdough edge-to-edge with butter.",
  "Layer bread, lettuce barrier, tuna mix, then top bread.",
  "Cut diagonally and serve. Stunning, Chef.",
];

const getSandwichIntent = (text) => {
  const t = text.toLowerCase();
  if (t.includes("whole recipe") || t.includes("full recipe") || t.includes("entire recipe") || t.includes("whole receipt") || t.includes("full receipt")) {
    return "full_recipe";
  }
  if (t.includes("what should i prepare") || t.includes("what do i prepare") || t.includes("ingredients")) {
    return "prepare";
  }
  if (t.includes("what's next") || t.includes("whats next") || t.includes("next")) {
    return "next";
  }
  if (t.includes("why")) {
    return "why";
  }
  if (t.includes("sandwich") || t.includes("tuna")) {
    return "start";
  }
  return null;
};

const getSandwichReply = (intent, stepIndex) => {
  if (intent === "full_recipe") {
    return "Chef, full recipe: drain tuna bone-dry. Mix tuna, red onion, celery, capers, lemon, minimal mayo. Toast buttered sourdough. Layer bread, lettuce barrier, tuna, top bread. Cut diagonally. Ready?";
  }
  if (intent === "prepare") {
    return "Chef, prep tuna, red onion, celery, capers, lemon, mayo, sourdough, lettuce. Ready?";
  }
  if (intent === "why") {
    return "Wax on lettuce protects the bread, Chef! No soggy mess. Next?";
  }
  if (intent === "start") {
    return "Yes Chef! Tuna sandwich. First, drain tuna completely. Ready?";
  }
  const nextStep = TUNA_SANDWICH_STEPS[Math.min(stepIndex, TUNA_SANDWICH_STEPS.length - 1)];
  return `Yes Chef! ${nextStep} Next?`;
};

const localChefReply = (userText, sandwichStep = 0) => {
  const t = userText.toLowerCase();
  const sandwichIntent = getSandwichIntent(userText);
  if (sandwichIntent) {
    return getSandwichReply(sandwichIntent, sandwichStep);
  }
  if (t.includes("pasta")) return "Yes Chef! Salted boil, al dente, sauce-finish one minute. Ready?";
  if (t.includes("egg")) return "Chef, low heat, constant stir, pull early for silk. Next step?";
  if (t.includes("chicken")) return "Chef, sear first, then cook to 165 Fahrenheit. Rest briefly. Ready?";
  if (t.includes("steak")) return "Yes Chef! Dry, salt, hard sear, rest five minutes. Next step?";
  if (t.includes("rice")) return "Chef, rinse rice, correct ratio, lid on, no peeking. Rest then fluff. Ready?";
  if (t.includes("sauce")) return "Chef, reduce gently, whisk butter last, taste salt-acid balance. Next step?";
  if (t.includes("salad")) return "Yes Chef! Dress leaves lightly, season last minute, keep crunch. Ready?";
  return `Chef, got it: ${userText}. Taste, adjust seasoning, and control heat. Next step?`;
};

const enforceFooboStyle = (text) => {
  let t = (text || "").replace(/\s+/g, " ").trim();
  if (!t) t = "Yes Chef! Fire’s under control. Ready?";
  if (!/(chef)/i.test(t)) t = `Chef, ${t}`;
  const hasPrompt = /(next step\?|ready\?)$/i.test(t);
  let words = t.split(" ");
  if (!hasPrompt && words.length > 13) {
    words = words.slice(0, 13);
  } else if (hasPrompt && words.length > 15) {
    words = words.slice(0, 15);
  }
  t = words.join(" ").replace(/[。！？，、;:]+$/g, "").trim();
  if (!hasPrompt) {
    t = `${t}${Math.random() > 0.5 ? " Next step?" : " Ready?"}`;
  }
  return t;
};

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPanic, setIsPanic] = useState(false);
  const [isFirePanic, setIsFirePanic] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("DARKCHEF online. Tap to speak.");
  const [sandwichStep, setSandwichStep] = useState(0);
  const [activeRecipe, setActiveRecipe] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const recognitionRef = useRef(null);
  const preferredVoiceRef = useRef(null);

  useEffect(() => {
    if (!isFirePanic) return;
    const timer = setTimeout(() => {
      setIsFirePanic(false);
      if (!isListening && !isSpeaking) setIsPanic(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [isFirePanic, isListening, isSpeaking]);

  useEffect(() => {
    if (!isSpeaking && !isListening && isPanic && !isFirePanic) {
      const timer = setTimeout(() => setIsPanic(false), 800);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isSpeaking, isListening, isPanic, isFirePanic]);

  const SpeechRecognition = useMemo(
    () => window.SpeechRecognition || window.webkitSpeechRecognition,
    []
  );

  useEffect(() => {
    if (!("speechSynthesis" in window)) return undefined;

    const pickPreferredVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;

      const preferred =
        voices.find((v) => /alex|daniel|david|fred|jorge|male/i.test(v.name)) ||
        voices.find((v) => /en-us|en_us/i.test(v.lang)) ||
        voices[0];

      preferredVoiceRef.current = preferred || null;
    };

    pickPreferredVoice();
    window.speechSynthesis.onvoiceschanged = pickPreferredVoice;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const speak = (text) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const parts = (text || "")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const chunks = parts.length ? parts : [text];

    let ended = 0;
    setIsSpeaking(true);

    const configForChunk = (chunk, index) => {
      const c = chunk.toLowerCase();
      const words = c.split(/\s+/).filter(Boolean).length;
      const questionBoost = /\?$/.test(chunk) ? 0.08 : 0;
      const exclaimBoost = /!$/.test(chunk) ? 0.06 : 0;
      const lengthRateAdjust = words > 12 ? -0.05 : words < 6 ? 0.05 : 0;
      const jitter = (Math.random() - 0.5) * 0.06;

      if (isPanic || /burn|fire|help|raw|sos/.test(c)) {
        return {
          rate: 1.14 + lengthRateAdjust + jitter,
          pitch: 0.72 + questionBoost * 0.3 + exclaimBoost * 0.2,
          volume: 1,
        };
      }
      if (/yes chef|stunning|great|nice/.test(c)) {
        return {
          rate: 1.02 + lengthRateAdjust + jitter,
          pitch: 0.9 + questionBoost + exclaimBoost,
          volume: 1,
        };
      }
      if (/ready\?|next\?/.test(c) || index === chunks.length - 1) {
        return {
          rate: 1.08 + lengthRateAdjust + jitter,
          pitch: 0.86 + questionBoost + 0.03,
          volume: 1,
        };
      }
      return {
        rate: 0.97 + lengthRateAdjust + jitter,
        pitch: 0.82 + questionBoost + exclaimBoost * 0.7,
        volume: 1,
      };
    };

    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (preferredVoiceRef.current) utterance.voice = preferredVoiceRef.current;
      const cfg = configForChunk(chunk, index);
      utterance.rate = Math.min(1.22, Math.max(0.82, cfg.rate));
      utterance.pitch = Math.min(1.1, Math.max(0.65, cfg.pitch));
      utterance.volume = cfg.volume;
      utterance.onend = () => {
        ended += 1;
        if (ended >= chunks.length) setIsSpeaking(false);
      };
      utterance.onerror = () => {
        ended += 1;
        if (ended >= chunks.length) setIsSpeaking(false);
      };
      window.speechSynthesis.speak(utterance);
    });
  };

  const askGemini = async (userText, contextText = "", history = []) => {
    if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_GEMINI_API_KEY") {
      return "Set VITE_GEMINI_API_KEY to unlock DARKCHEF intelligence.";
    }

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 100,
            },
            contents: [
              ...history,
              {
                role: "user",
                parts: [
                  {
                    text: `${FOOBO_SYSTEM_PROMPT}${contextText ? `\nContext: ${contextText}` : ""}\nUser said: ${userText}`,
                  },
                ],
              },
            ],
          }),
        }
      );

      if (!res.ok) throw new Error("Gemini request failed");
      const data = await res.json();
      return (
        data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "Signal received, but no recipe payload returned."
      );
    } catch {
      return "Network turbulence in the kitchen grid. Try again.";
    }
  };

  const extractTokenRouterText = (data) => {
    const anthropicContent = data?.content;
    if (Array.isArray(anthropicContent)) {
      return anthropicContent
        .map((item) => (typeof item?.text === "string" ? item.text : ""))
        .join("")
        .trim();
    }
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((item) => (typeof item === "string" ? item : item?.text || ""))
        .join("")
        .trim();
    }
    return "";
  };

  const isAnthropicTokenRouterModel = (model) => model.toLowerCase().startsWith("anthropic/");

  const isPanicText = (text) => {
    const t = text.toLowerCase();
    return (
      t.includes("chef, help") ||
      t.includes("chef help") ||
      t.includes("i need help chef") ||
      t.includes("help!") ||
      t.includes("it's burning") ||
      t.includes("it is burning") ||
      t.includes("i burn my kitchen") ||
      t.includes("my kitchen is on fire") ||
      t.includes("kitchen on fire") ||
      t.includes("i messed up") ||
      t.includes("i screwed up") ||
      t.includes("panic")
    );
  };

  const isFireText = (text) => {
    const t = text.toLowerCase();
    return (
      /\bburn(ed|ing)?\b/.test(t) ||
      /\bsmok(e|y)\b/.test(t) ||
      /\bfire\b/.test(t) ||
      t.includes("kitchen on fire") ||
      t.includes("my kitchen is on fire") ||
      t.includes("i burn my kitchen") ||
      t.includes("i burned my kitchen") ||
      t.includes("my kitchen burned")
    );
  };

  const getPanicAdvice = (text) => {
    const t = text.toLowerCase();
    if (t.includes("burn") || t.includes("smoke")) {
      return "It’s raw, Chef! Off heat now, move pan, salvage top layer, rebalance with acid. Ready?";
    }
    if (t.includes("salt")) {
      return "Chef, dilute now with unsalted liquid, then add bulk. No sugar trick. Next?";
    }
    if (t.includes("spicy") || t.includes("hot")) {
      return "Chef, cool heat with dairy or fat, then bulk it up. Taste again. Ready?";
    }
    return "Yes Chef! Pan off heat, stabilize, taste once, then correct salt-acid-fat balance. Next?";
  };

  const askTokenRouter = async (userText, contextText = "", history = []) => {
    const isAnthropic = isAnthropicTokenRouterModel(TOKENROUTER_MODEL);
    const url = isAnthropic ? resolveTokenRouterMessagesUrl() : resolveTokenRouterChatUrl();
    const normalizedHistory = history.flatMap((item) => {
      const text = item?.parts?.map((part) => part?.text || "").join(" ").trim();
      if (!text) return [];
      return [{ role: item.role === "model" ? "assistant" : "user", content: text }];
    });
    const body = isAnthropic
      ? {
          model: TOKENROUTER_MODEL,
          temperature: 0.7,
          max_tokens: 300,
          system: `${FOOBO_SYSTEM_PROMPT}${contextText ? `\nContext: ${contextText}` : ""}`,
          messages: [...normalizedHistory, { role: "user", content: userText }],
        }
      : {
          model: TOKENROUTER_MODEL,
          temperature: 0.7,
          messages: [
            ...normalizedHistory,
            {
              role: "system",
              content: `${FOOBO_SYSTEM_PROMPT}${contextText ? `\nContext: ${contextText}` : ""}`,
            },
            { role: "user", content: userText },
          ],
        };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKENROUTER_API_KEY}`,
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`TokenRouter failed on ${TOKENROUTER_MODEL}: ${detail}`);
    }

    const text = extractTokenRouterText(data);
    if (!text) {
      throw new Error(`TokenRouter failed on ${TOKENROUTER_MODEL}: empty response.`);
    }

    return text;
  };

  const handleUserText = async (text) => {
    const fireIntent = isFireText(text);
    const sandwichIntent = getSandwichIntent(text);
    const nextSandwichStep =
      sandwichIntent === "next"
        ? Math.min(sandwichStep + 1, TUNA_SANDWICH_STEPS.length - 1)
        : sandwichIntent
          ? 0
          : sandwichStep;
    const contextText =
      activeRecipe === "tuna_sandwich" || sandwichIntent
        ? `Current recipe: tuna sandwich. Current step: ${TUNA_SANDWICH_STEPS[nextSandwichStep]}.`
        : "";
    const requestHistory = chatHistory.slice(-6);
    if (sandwichIntent) {
      setActiveRecipe("tuna_sandwich");
      if (sandwichIntent === "start" || sandwichIntent === "prepare") {
        setSandwichStep(0);
      } else if (sandwichIntent === "next") {
        setSandwichStep((prev) => Math.min(prev + 1, TUNA_SANDWICH_STEPS.length - 1));
      }
    } else if (!text.toLowerCase().includes("why")) {
      setActiveRecipe("");
      setSandwichStep(0);
    }

    // Full recipe requests should bypass the live model so the user always gets
    // the entire sandwich flow instead of a compressed single-step answer.
    if (sandwichIntent === "full_recipe") {
      const fullRecipe = getSandwichReply("full_recipe", 0);
      setAiResponse(fullRecipe);
      speak(fullRecipe);
      return;
    }

    if (isPanicText(text)) {
      setIsPanic(true);
      setIsFirePanic(fireIntent);
      const panicAnswer = getPanicAdvice(text);
      const styled = enforceFooboStyle(panicAnswer);
      setAiResponse(styled);
      speak(styled);
      return;
    }
    if (!fireIntent) {
      setIsPanic(false);
      setIsFirePanic(false);
    }
    let answer = "";
    if (TOKENROUTER_API_KEY) {
      try {
        answer = await askTokenRouter(text, contextText, requestHistory);
      } catch (err) {
        const detail = err?.message || "TokenRouter failed.";
        if (GEMINI_API_KEY && GEMINI_API_KEY !== "YOUR_GEMINI_API_KEY") {
          answer = await askGemini(text, contextText, requestHistory);
        } else {
          answer = `${detail} Using local rescue brain.`;
        }
      }
    } else if (GEMINI_API_KEY && GEMINI_API_KEY !== "YOUR_GEMINI_API_KEY") {
      answer = await askGemini(text, contextText, requestHistory);
    } else {
      const fallbackStep = nextSandwichStep;
      answer = localChefReply(text, activeRecipe === "tuna_sandwich" || sandwichIntent ? fallbackStep : 0);
    }
    const styled = enforceFooboStyle(answer);
    setChatHistory((prev) => [
      ...prev,
      { role: "user", parts: [{ text }] },
      { role: "model", parts: [{ text: styled }] },
    ]);
    setAiResponse(styled);
    speak(styled);
  };

  const startListening = () => {
    if (!SpeechRecognition) {
      setAiResponse("Speech recognition is not supported in this browser.");
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setTranscript("");
      setIsListening(true);
      setAiResponse("Listening. Speak your command.");
    };

    recognition.onresult = (event) => {
      let interim = "";
      let finalText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += chunk;
        else interim += chunk;
      }

      setTranscript((finalText || interim).trim());

      if (finalText.trim()) {
        handleUserText(finalText.trim());
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setAiResponse("Command unclear. Tap DARKCHEF and try again.");
    };

    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  };

  return (
    <main className={`relative min-h-screen overflow-hidden text-zinc-100 ${isPanic ? "bg-[#2a0808]" : "bg-[#22140b]"}`}>
      {isPanic && (
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={isFirePanic ? { opacity: [0.35, 0.85, 0.3] } : { opacity: [0.2, 0.5, 0.2] }}
          transition={{ duration: isFirePanic ? 0.35 : 0.9, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background:
              "radial-gradient(circle at 50% 20%, rgba(239,68,68,0.35) 0%, transparent 48%), radial-gradient(circle at 50% 80%, rgba(220,38,38,0.28) 0%, transparent 55%)",
          }}
        />
      )}
      {!isPanic && (
        <>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(255,215,155,0.32)_0%,transparent_42%),radial-gradient(circle_at_82%_10%,rgba(255,186,120,0.24)_0%,transparent_44%),linear-gradient(to_bottom,rgba(70,46,31,0.65)_0%,rgba(28,18,11,0.9)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[54%] bg-[linear-gradient(to_bottom,rgba(118,88,63,0.26)_0%,rgba(92,69,50,0.18)_55%,transparent_100%)]" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.12] [transform:perspective(1100px)_rotateX(18deg)_scale(1.12)] [transform-origin:50%_0%] bg-[linear-gradient(to_right,rgba(255,248,232,0.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,248,232,0.18)_1px,transparent_1px)] bg-[size:56px_56px]" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.1] [transform:perspective(900px)_rotateX(24deg)_scale(1.18)] [transform-origin:50%_0%] bg-[repeating-linear-gradient(90deg,rgba(255,240,220,0.14)_0px,rgba(255,240,220,0.14)_1px,transparent_1px,transparent_80px)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] bg-[linear-gradient(to_top,rgba(44,29,19,0.98)_0%,rgba(44,29,19,0.75)_40%,rgba(44,29,19,0.2)_82%,transparent_100%)]" />
          <div className="pointer-events-none absolute inset-x-[3%] bottom-[31%] h-[8%] rounded-t-[24px] bg-[linear-gradient(to_bottom,rgba(195,169,143,0.14)_0%,rgba(115,88,65,0.22)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-[28%] h-[2px] bg-amber-100/25" />
          <div className="pointer-events-none absolute inset-x-0 bottom-[14%] h-[1px] bg-amber-50/20" />
          <svg className="pointer-events-none absolute inset-0 opacity-68" viewBox="0 0 1200 800" fill="none">
            <defs>
              <linearGradient id="bgPaperA" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#efe2c8" />
                <stop offset="100%" stopColor="#cfb089" />
              </linearGradient>
              <linearGradient id="bgPaperB" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#f3ead8" />
                <stop offset="100%" stopColor="#d7b88f" />
              </linearGradient>
              <filter id="bgPropAO" x="-30%" y="-30%" width="170%" height="170%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#2f2014" floodOpacity="0.36" />
              </filter>
            </defs>
            <g opacity="0.34" stroke="#f6e2c3" strokeWidth="2">
              <line x1="110" y1="176" x2="110" y2="286" />
              <line x1="146" y1="176" x2="146" y2="286" />
              <line x1="182" y1="176" x2="182" y2="286" />
            </g>
            <g opacity="0.56" filter="url(#bgPropAO)">
              <rect x="84" y="160" width="124" height="16" rx="8" fill="url(#bgPaperA)" stroke="#b59266" />
              <rect x="95" y="288" width="22" height="44" rx="10" fill="url(#bgPaperB)" stroke="#b59266" />
              <rect x="131" y="288" width="22" height="44" rx="10" fill="url(#bgPaperB)" stroke="#b59266" />
              <rect x="167" y="288" width="22" height="44" rx="10" fill="url(#bgPaperB)" stroke="#b59266" />
            </g>
            <g opacity="0.52" filter="url(#bgPropAO)">
              <ellipse cx="980" cy="244" rx="74" ry="48" fill="#59422e" />
              <ellipse cx="980" cy="236" rx="60" ry="36" fill="url(#bgPaperA)" stroke="#ad8a61" />
              <rect x="1048" y="235" width="84" height="12" rx="6" fill="url(#bgPaperB)" stroke="#ad8a61" />
            </g>
            <g opacity="0.48" filter="url(#bgPropAO)">
              <rect x="804" y="130" width="162" height="12" rx="6" fill="url(#bgPaperA)" />
              <path d="M828 142v38" stroke="#e7d7bf" strokeWidth="4" strokeLinecap="round" />
              <path d="M870 142v46" stroke="#e7d7bf" strokeWidth="4" strokeLinecap="round" />
              <path d="M912 142v40" stroke="#e7d7bf" strokeWidth="4" strokeLinecap="round" />
              <circle cx="828" cy="184" r="8" fill="url(#bgPaperB)" stroke="#b58f63" />
              <rect x="862" y="186" width="16" height="25" rx="8" fill="url(#bgPaperB)" stroke="#b58f63" />
              <circle cx="912" cy="186" r="9" fill="url(#bgPaperB)" stroke="#b58f63" />
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-x-0 top-[6%] h-[10px] bg-gradient-to-r from-transparent via-zinc-100/45 to-transparent blur-[1px]" />
          <div className="pointer-events-none absolute inset-x-0 top-[7.5%] h-[3px] bg-gradient-to-r from-transparent via-zinc-200/65 to-transparent" />
          <div className="pointer-events-none absolute inset-x-[8%] top-[9.5%] h-[2px] bg-gradient-to-r from-transparent via-zinc-50/40 to-transparent" />
          <motion.div
            className="pointer-events-none absolute bottom-[10%] left-[18%] h-24 w-24 rounded-full bg-orange-300/20 blur-2xl"
            animate={{ opacity: [0.18, 0.42, 0.2], scale: [1, 1.12, 0.96, 1.08, 1] }}
            transition={{ duration: 0.55, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="pointer-events-none absolute bottom-[10%] right-[18%] h-24 w-24 rounded-full bg-amber-200/20 blur-2xl"
            animate={{ opacity: [0.16, 0.38, 0.18], scale: [1.02, 0.95, 1.1, 1] }}
            transition={{ duration: 0.62, repeat: Infinity, ease: "easeInOut", delay: 0.1 }}
          />
          <motion.div
            className="pointer-events-none absolute inset-x-[24%] bottom-[11%] h-[5px] rounded-full bg-gradient-to-r from-orange-300/10 via-amber-200/70 to-orange-300/10 blur-[1px]"
            animate={{ opacity: [0.35, 0.9, 0.4], scaleX: [0.94, 1.06, 0.98] }}
            transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="pointer-events-none absolute left-[12%] top-[20%] h-36 w-36 rounded-full bg-amber-100/10 blur-3xl"
            animate={{ x: [0, 20, 0], y: [0, -8, 0], opacity: [0.25, 0.45, 0.25] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="pointer-events-none absolute right-[10%] top-[24%] h-40 w-40 rounded-full bg-orange-200/10 blur-3xl"
            animate={{ x: [0, -18, 0], y: [0, -10, 0], opacity: [0.2, 0.4, 0.2] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
          />
        </>
      )}

      <section className="relative z-10 mx-auto grid min-h-screen w-full max-w-7xl grid-rows-[auto_1fr_auto] gap-6 px-5 py-6 [perspective:1400px] sm:px-8 lg:px-12">
        <header className="flex items-end justify-between rounded-2xl border border-amber-100/30 bg-black/15 px-5 py-4 shadow-[0_20px_40px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-md">
          <div>
            <p className="text-[10px] uppercase tracking-[0.42em] text-amber-200/70">Luxury Kitchen Intelligence</p>
            <h1
              className="mt-1 text-5xl font-semibold tracking-[0.12em] text-amber-50 sm:text-6xl"
              style={{
                fontFamily: '"Bodoni Moda", "Didot", "Playfair Display", "Times New Roman", serif',
                letterSpacing: "0.14em",
                textShadow: "0 1px 0 rgba(255,255,255,0.18), 0 10px 24px rgba(0,0,0,0.45)",
              }}
            >
              DARKCHEF
            </h1>
          </div>
          <div className="text-right text-xs uppercase tracking-[0.24em] text-amber-100/70">
            <p>Unit 01</p>
            <p>{isPanic ? "SOS Alert" : isListening ? "Input Active" : isSpeaking ? "Voice Output" : "Standby"}</p>
          </div>
        </header>

        <div className="grid items-center gap-6 lg:grid-cols-[1fr_340px]">
          <div className="relative flex min-h-[430px] items-center justify-center rounded-3xl border border-amber-50/35 bg-black/12 p-6 [transform:translateZ(24px)_rotateX(2deg)] shadow-[0_40px_100px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.2),inset_0_-36px_60px_rgba(59,37,22,0.24)] backdrop-blur-md">
            {isListening && (
              <motion.div
                className="absolute h-[340px] w-[340px] rounded-full border border-amber-200/50"
                animate={{ scale: [1, 1.1, 1], opacity: [0.3, 0.9, 0.3] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            {isFirePanic && (
              <>
                <motion.div
                  className="pointer-events-none absolute h-[360px] w-[360px] rounded-full border-2 border-red-400/70"
                  animate={{ scale: [1, 1.35], opacity: [0.9, 0] }}
                  transition={{ duration: 0.55, repeat: Infinity, ease: "easeOut" }}
                />
                <motion.div
                  className="pointer-events-none absolute h-[420px] w-[420px] rounded-full border-2 border-orange-300/60"
                  animate={{ scale: [1, 1.4], opacity: [0.8, 0] }}
                  transition={{ duration: 0.7, repeat: Infinity, ease: "easeOut", delay: 0.15 }}
                />
                <motion.div
                  className="pointer-events-none absolute h-[230px] w-[230px] rounded-full bg-red-500/20 blur-2xl"
                  animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0.9, 0.4] }}
                  transition={{ duration: 0.4, repeat: Infinity }}
                />
              </>
            )}
            <motion.button
              onClick={startListening}
              whileTap={{ scale: 0.985 }}
              whileHover={{ rotateX: -2.5, rotateY: 2, y: -2 }}
              transition={{ type: "spring", stiffness: 180, damping: 18, mass: 0.8 }}
              className="group relative rounded-[2rem] border border-amber-100/35 bg-[#140d07]/85 p-5 [transform:translateZ(40px)] shadow-[0_24px_70px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-20px_45px_rgba(30,18,12,0.35)]"
              aria-label="Talk to DARKCHEF"
            >
              <div className="pointer-events-none absolute inset-0 rounded-[2rem] bg-gradient-to-br from-amber-200/14 via-transparent to-orange-500/18" />
              <div className="pointer-events-none absolute left-4 right-4 top-3 h-8 rounded-full bg-white/10 blur-md" />
              <div className="pointer-events-none absolute inset-[10px] rounded-[1.5rem] opacity-25 mix-blend-soft-light bg-[radial-gradient(circle_at_20%_18%,rgba(255,255,255,0.38)_0%,transparent_45%),repeating-linear-gradient(14deg,rgba(255,255,255,0.09)_0px,rgba(255,255,255,0.09)_1px,transparent_1px,transparent_6px)]" />
              <motion.svg
                width="280"
                height="320"
                viewBox="0 0 280 320"
                className="relative z-10"
                animate={
                  isFirePanic
                    ? { x: [-3, 4, -4, 4, -2, 0], y: [0, -2, 2, -2, 0], rotate: [-1.2, 1.2, -1.2, 1.2, 0] }
                    : isListening
                    ? { y: [0, -1, 0], rotate: [-1.2, -1.8, -1.2] }
                    : isSpeaking
                      ? { y: [0, -3, 0, -2, 0], rotate: [0, -1, 1, 0] }
                      : { y: [0, -1.5, 0], scale: [1, 1.01, 1] }
                }
                transition={{ duration: isFirePanic ? 0.24 : isSpeaking ? 0.34 : 3, repeat: Infinity, ease: "easeInOut" }}
              >
                <defs>
                  <linearGradient id="qHat" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#cfd3d9" />
                    <stop offset="55%" stopColor="#ece4d3" />
                    <stop offset="100%" stopColor="#f4efe5" />
                  </linearGradient>
                  <linearGradient id="qHatBand" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#dfe2e7" />
                    <stop offset="100%" stopColor="#f8f8f8" />
                  </linearGradient>
                  <radialGradient id="qFace" cx="42%" cy="36%" r="68%">
                    <stop offset="0%" stopColor="#f6dfad" />
                    <stop offset="100%" stopColor="#d8b87f" />
                  </radialGradient>
                  <linearGradient id="qCoat" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0%" stopColor="#f7f2e6" />
                    <stop offset="100%" stopColor="#ddd2bc" />
                  </linearGradient>
                </defs>
                <ellipse cx="140" cy="304" rx="88" ry="14" fill="rgba(0,0,0,0.34)" />

                {isListening && (
                  <>
                    <motion.circle cx="140" cy="170" r="92" fill="none" stroke="#86efac" strokeWidth="2" animate={{ scale: [1, 1.18], opacity: [0.6, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />
                    <motion.circle cx="140" cy="170" r="78" fill="none" stroke="#4ade80" strokeWidth="2" animate={{ scale: [1, 1.22], opacity: [0.5, 0] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.3 }} />
                  </>
                )}

                <path d="M82 42L95 22L112 36L126 16L141 34L155 16L170 36L187 22L200 42L200 96L82 96Z" fill="url(#qHat)" stroke="#c9c2b2" strokeWidth="1.4" />
                <path d="M96 28L100 96M113 34L116 96M130 20L133 96M147 22L148 96M164 34L164 96M181 28L178 96" stroke="#dbd4c4" strokeWidth="1.1" />
                <rect x="82" y="88" width="118" height="22" rx="10" fill="url(#qHatBand)" stroke="#cfd3d8" strokeWidth="1.3" />
                <motion.circle cx="80" cy="93" r="5" fill={isListening ? "#22c55e" : "#f59e0b"} animate={isListening ? { opacity: [0.45, 1, 0.45] } : { opacity: 0.45 }} transition={{ duration: 0.8, repeat: Infinity }} />
                <motion.circle cx="202" cy="93" r="5" fill={isListening ? "#22c55e" : "#f59e0b"} animate={isListening ? { opacity: [0.45, 1, 0.45] } : { opacity: 0.45 }} transition={{ duration: 0.8, repeat: Infinity, delay: 0.2 }} />

                <ellipse cx="84" cy="142" rx="11" ry="15" fill="#d59a59" />
                <ellipse cx="196" cy="142" rx="11" ry="15" fill="#d59a59" />
                <ellipse cx="140" cy="148" rx="55" ry="46" fill="url(#qFace)" stroke="#c8b07f" strokeWidth="1.2" />
                <ellipse cx="124" cy="132" rx="18" ry="10" fill="rgba(255,255,255,0.16)" />
                <path d="M92 118C106 102 174 102 188 118L171 123C162 116 118 116 109 123Z" fill="#725940" />
                <path d="M114 136L127 133" stroke="#7d6847" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M153 133L166 136" stroke="#7d6847" strokeWidth="2.4" strokeLinecap="round" />
                {isFirePanic ? (
                  <>
                    <path d="M110 134L129 143" stroke="#7f1d1d" strokeWidth="5" strokeLinecap="round" />
                    <path d="M170 134L151 143" stroke="#7f1d1d" strokeWidth="5" strokeLinecap="round" />
                    <circle cx="122" cy="147" r="7" fill="#0f0f0f" />
                    <circle cx="158" cy="147" r="7" fill="#0f0f0f" />
                    <motion.path
                      d="M124 168L130 160L136 168L142 160L148 168L154 160"
                      fill="none"
                      stroke="#b91c1c"
                      strokeWidth="5"
                      strokeLinecap="round"
                      animate={{ y: [0, -1, 0, 1, 0] }}
                      transition={{ duration: 0.2, repeat: Infinity }}
                    />
                  </>
                ) : (
                  <>
                    <circle cx="122" cy="145" r="7" fill="#0f0f0f" />
                    <circle cx="158" cy="145" r="7" fill="#0f0f0f" />
                    <path d="M129 165C135 171 145 171 151 165" fill="none" stroke="#db9340" strokeWidth="4" strokeLinecap="round" />
                  </>
                )}
                <circle cx="106" cy="154" r="6.3" fill="#e8a07d" opacity="0.4" />
                <circle cx="174" cy="154" r="6.3" fill="#e8a07d" opacity="0.4" />

                <rect x="98" y="178" width="84" height="8" rx="4" fill="#ddd0b4" />
                <path d="M131 186L149 186L141 198Z" fill="#e7ad47" />
                <rect x="98" y="200" width="84" height="82" rx="10" fill="url(#qCoat)" stroke="#c8bca2" strokeWidth="1.1" />
                <path d="M140 200L154 214" stroke="#cec2a8" strokeWidth="1.2" />
                <path d="M140 200L126 214" stroke="#cec2a8" strokeWidth="1.2" />
                <rect x="150" y="214" width="12" height="3" rx="1.5" fill="#c3b79f" />
                <ellipse cx="112" cy="212" rx="16" ry="6" fill="#d2c8b4" opacity="0.6" />
                <ellipse cx="168" cy="212" rx="16" ry="6" fill="#eee5d1" opacity="0.6" />

                <motion.g animate={isSpeaking ? { rotate: [6, 14, 8], x: [0, -2, 0], y: [0, -1, 0] } : { rotate: 8 }} transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut" }} style={{ transformOrigin: "82px 197px" }}>
                  <rect x="73" y="206" width="22" height="56" rx="10" fill="#efe7d5" stroke="#c9bda4" strokeWidth="1.1" />
                  <circle cx="84" cy="265" r="7" fill="#d0a267" />
                </motion.g>
                <motion.g animate={isSpeaking ? { rotate: [-6, -14, -8], x: [0, 2, 0], y: [0, -1, 0] } : { rotate: -8 }} transition={{ duration: 0.52, repeat: Infinity, ease: "easeInOut", delay: 0.08 }} style={{ transformOrigin: "199px 197px" }}>
                  <rect x="185" y="206" width="22" height="56" rx="10" fill="#efe7d5" stroke="#c9bda4" strokeWidth="1.1" />
                  <circle cx="196" cy="265" r="7" fill="#d0a267" />
                </motion.g>

                <circle cx="121" cy="223" r="3.3" fill="#8f8675" />
                <circle cx="121" cy="239" r="3.3" fill="#8f8675" />
                <circle cx="121" cy="255" r="3.3" fill="#8f8675" />
                <circle cx="159" cy="223" r="3.3" fill="#8f8675" />
                <circle cx="159" cy="239" r="3.3" fill="#8f8675" />
                <circle cx="159" cy="255" r="3.3" fill="#8f8675" />
                <path d="M118 282L136 282L132 304L113 304Z" fill="#ddd2b9" />
                <path d="M145 282L163 282L167 304L148 304Z" fill="#ccb996" />
                <rect x="108" y="301" width="30" height="11" rx="2.5" fill="#7b532f" />
                <rect x="147" y="301" width="30" height="11" rx="2.5" fill="#7b532f" />
              </motion.svg>
              <div className="relative z-10 mt-2 flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.24em] text-amber-100/90 [text-shadow:0_1px_0_rgba(0,0,0,0.6)]">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    isPanic
                      ? "bg-red-400 shadow-[0_0_14px_rgba(248,113,113,0.95)]"
                      : isListening
                        ? "bg-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.9)]"
                        : "bg-zinc-500"
                  }`}
                />
                {isPanic ? "SOS Rescue" : isListening ? "Listening" : isSpeaking ? "Speaking" : "Tap To Command"}
              </div>
            </motion.button>
          </div>

          <aside className="rounded-3xl border border-amber-100/30 bg-black/15 p-5 [transform:translateZ(18px)_rotateY(-2deg)] shadow-[0_26px_70px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md">
            <p className="text-[10px] uppercase tracking-[0.34em] text-amber-200/75">Live Interaction</p>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-amber-200/70">Live Transcript</p>
                <p className="min-h-[58px] text-sm text-zinc-200">{transcript || "..."}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-orange-200/75">DARKCHEF Response</p>
                <p className="min-h-[90px] text-sm text-zinc-100">{aiResponse}</p>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
                <span className="text-zinc-300">Status</span>
                <span className={isPanic ? "text-red-300" : "text-amber-200"}>
                  {isPanic ? "SOS Alert" : isListening ? "Listening" : isSpeaking ? "Speaking" : "Standby"}
                </span>
              </div>
            </div>
          </aside>
        </div>

        <footer className="h-2" />
      </section>
    </main>
  );
}
