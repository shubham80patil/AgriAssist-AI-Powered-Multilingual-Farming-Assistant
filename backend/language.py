"""Offline-only inference. Load from the explicit installation for each call."""
import os
import re
import threading
import unicodedata
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error")

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
LOCK = threading.Lock()
SPEECH = {"kn": "Whisper Small Vaani Kannada", "hi": "Whisper Small Vaani Hindi", "en": "Whisper Small English"}
# Parallel reference questions used for nearest-example classification without training.
EXAMPLES = {
    "irrigation": ["When should I water my crop?", "सिंचाई कब करनी चाहिए?", "ಬೆಳೆಗೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?"],
    "nutrition": ["Which fertilizer should I use?", "कौन सी खाद डालूं?", "ಯಾವ ಗೊಬ್ಬರ ಹಾಕಬೇಕು?"],
    "crop health": ["Why are the leaves turning yellow?", "पत्ते पीले क्यों हो रहे हैं?", "ಎಲೆಗಳು ಏಕೆ ಹಳದಿಯಾಗುತ್ತಿವೆ?"],
    "pests": ["How do I manage insect pests?", "कीट का नियंत्रण कैसे करें?", "ಕೀಟಗಳನ್ನು ನಿಯಂತ್ರಿಸುವುದು ಹೇಗೆ?"],
    "planting": ["How should I sow seeds and prepare the soil?", "बीज की बुवाई कैसे करूं?", "ಬೀಜ ಬಿತ್ತನೆ ಹೇಗೆ ಮಾಡಬೇಕು?"],
    "harvest": ["When should I harvest?", "कटाई कब करनी चाहिए?", "ಕೊಯ್ಲು ಯಾವಾಗ ಮಾಡಬೇಕು?"],
    "weather": ["Is it going to rain tomorrow?", "क्या कल बारिश होगी?", "ನಾಳೆ ಮಳೆ ಬರಬಹುದೇ?"],
    "farm records": ["What did I apply last time on my farm?", "मेरे खेत में कितनी फसलें हैं?", "ನನ್ನ ಜಮೀನಿನಲ್ಲಿ ಎಷ್ಟು ಬೆಳೆಗಳಿವೆ?"]
}
TERMS = {
    "irrigation": "water|irrigat|moisture|drip|paani|neeru|ಸಿಂಚನ|ನೀರ|ನೀರಾವರಿ|पानी|सिंचाई",
    "nutrition": "fertili|urea|nutrient|nitrogen|manure|compost|खाद|उर्वरक|ಗೊಬ್ಬರ|ಯೂರಿಯಾ",
    "crop health": "yellow|disease|curl|wilt|spots|ಹಳದಿ|ರೋಗ|पीले|पीली|रोग",
    "pests": "pest|insect|worm|bug|fly|flies|कीट|किड़|ಕೀಟ|ಹುಳು",
    "planting": "sow|seed|transplant|soil|planting|ಮಣ್ಣು|ಬಿತ್ತ|ಬೀಜ|मिट्टी|बुवाई|बीज",
    "harvest": "harvest|ಕೊಯ್ಲ|कटाई",
    "weather": "weather|rain|ಮಳೆ|ಹವಾಮಾನ|बारिश|मौसम"
}
CROPS = {"paddy":"paddy|rice|भात|धान|ಭತ್ತ|ಬತ್ತ", "tomato":"tomato|ಟೊಮೆಟೊ|ಟೊಮ್ಯಾಟೊ|टमाटर",
         "maize":"maize|corn|ಮೆಕ್ಕೆಜೋಳ|मक्का", "ragi":"ragi|finger millet|ರಾಗಿ|रागी",
         "wheat":"wheat|ಗೋಧಿ|गेहूं", "cotton":"cotton|ಹತ್ತಿ|कपास", "sugarcane":"sugarcane|ಕಬ್ಬು|गन्ना"}
ENTITIES = {**CROPS, "yellow leaves":"yellow|ಹಳದಿ|पील", "leaf curl":"curl|ಮುರುಟು|मुड़",
            "flowering":"flower|ಹೂವ|फूल", "tillering":"tiller|ತೆಂಡೆ|कल्ले", "urea":"urea|ಯೂರಿಯಾ|यूरिया",
            "compost":"compost|ಕಾಂಪೋಸ್ಟ್|कम्पोस्ट", "whiteflies":"whitefl|ಬಿಳಿನೊಣ|सफेद मक्खी"}

def normalize(query):
    cleaned = " ".join(unicodedata.normalize("NFKC", query).split())
    cleaned = re.sub(r"([!?,.])\1+", r"\1", cleaned)
    return re.sub(r"\bfert[iy]l[iy]zer(s?)\b", r"fertilizer\1", cleaned, flags=re.I)

def matches(text, pattern):
    return any((re.search(r"\b"+word, text) if word.isascii() else word in text) for word in pattern.split("|"))

def indicbert(text):
    from transformers import AutoModel, AutoTokenizer
    import torch
    path = MODELS / "indicbert"
    tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True)
    model = AutoModel.from_pretrained(path, add_pooling_layer=False, local_files_only=True).eval()
    examples = [(k, s) for k, values in EXAMPLES.items() for s in values]
    def embed(strings):
        tokens = tokenizer(strings, padding=True, truncation=True, max_length=128, return_tensors="pt")
        hidden = model(**tokens).last_hidden_state
        mask = tokens.attention_mask.unsqueeze(-1)
        return torch.nn.functional.normalize((hidden * mask).sum(1) / mask.sum(1), dim=1)
    with torch.inference_mode():
        scores = embed([s for _,s in examples]) @ embed([text])[0]
        i = scores.argmax().item()
        return {"prediction": examples[i][0], "similarity": round(scores[i].item(),4),
                "nearest_example": examples[i][1]}

def analyze(query, farm):
    cleaned = normalize(query)
    text = cleaned.lower()
    terms = [key for key, pattern in TERMS.items() if matches(text,pattern)]
    entities = [key for key, pattern in ENTITIES.items() if matches(text,pattern)]
    for name in [farm.location, farm.district, farm.state, *(c.name for c in farm.crops)]:
        if name.lower() in text and name.lower() not in entities:
            entities.append(name.lower())
    result = {"normalized":cleaned, "entities":entities, "keywords":terms}
    if (MODELS / "indicbert/pytorch_model.bin").exists():
        try:
            with LOCK:
                result.update(indicbert(cleaned))
        except Exception as exc:
            result["error"] = f"IndicBERT unavailable ({type(exc).__name__})"
    else:
        result["error"] = "IndicBERT not installed"
    result["intent"] = terms[0] if terms else result.get("prediction", "general")
    return result

def transcribe(lang, pcm):
    import numpy as np
    from transformers import WhisperProcessor, WhisperForConditionalGeneration
    import torch
    audio = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    if np.abs(audio).max() < 0.003:
        raise ValueError("No speech detected.")
    path = MODELS / lang
    processor = WhisperProcessor.from_pretrained(path, local_files_only=True)
    model = WhisperForConditionalGeneration.from_pretrained(path, local_files_only=True).eval()
    batch = processor(audio, sampling_rate=16000, return_tensors="pt", return_attention_mask=True)
    with torch.inference_mode():
        options = {} if lang == "en" else {"language": lang, "task":"transcribe"}
        ids = model.generate(input_features=batch.input_features, attention_mask=batch.attention_mask,
                             max_new_tokens=160, **options)
    return processor.batch_decode(ids, skip_special_tokens=True)[0].strip()
