"""Repeatable, small pipeline checks on fictional records. No API calls unless --live."""
import argparse
import json
import sys
import time
import wave

from backend.adviser import generate, retrieve
from backend.farm import demo
from backend.language import analyze, transcribe, SPEECH

CASES = [
    ("en", "When should I water my maize?", "irrigation", "TNAU-maize"),
    ("hi", "धान को पानी कब दें?", "irrigation", "KB-PAD-023"),
    ("kn", "ಭತ್ತಕ್ಕೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?", "irrigation", "KB-PAD-023"),
    ("en", "What is causing my tomato leaves to curl?", "crop health", "TNAU-tomato"),
    ("hi", "धान की कटाई कैसे करें?", "harvest", "KB-PAD-046"),
    ("kn", "ಭತ್ತಕ್ಕೆ ಯಾವ ಗೊಬ್ಬರ ಬೇಕು?", "nutrition", "KB-PAD-043"),
]

def run(lang, question, expected, reference, live):
    farm = demo()
    start = time.perf_counter()
    info = analyze(question, farm)
    docs = retrieve(info, farm)
    ids = [d["id"] for d in docs]
    row = dict(language=lang, question=question, expected=expected, analysis=info,
               preparation_ms=round((time.perf_counter()-start)*1000),
               references=ids, reference_hit=reference in ids)
    if live:
        common = dict(farm=farm.context(),recent_turns=[],question=question)
        # Hold the farm and retrieved records fixed to measure the contribution of NLU.
        row["gemini"] = generate(common, lang)
        row["gemini_with_references"] = generate(dict(common, references=docs), lang)
        row["full"] = generate(dict(common, references=docs, analysis=info), lang)
    return row

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--live",action="store_true",help="Three Gemini calls per case")
    parser.add_argument("--case",type=int,choices=range(1,len(CASES)+1))
    parser.add_argument("--audio",help="16 kHz mono 16-bit PCM WAV, up to 30 seconds")
    parser.add_argument("--language",choices=SPEECH,default="en")
    args = parser.parse_args()
    if args.audio:
        with wave.open(args.audio, "rb") as f:
            if (f.getframerate(),f.getnchannels(),f.getsampwidth()) != (16000,1,2) or f.getnframes()>480000:
                parser.error("Expected 16 kHz mono 16-bit WAV up to 30 seconds.")
            print(SPEECH[args.language], transcribe(args.language, f.readframes(f.getnframes())))
    else:
        cases = [CASES[args.case-1]] if args.case else CASES
        rows = [run(*example,args.live) for example in cases]
        print(json.dumps({
            "cases":rows, "sample_size":len(rows),
            "raw_model_matches":sum(r["expected"]==r["analysis"].get("prediction") for r in rows),
            "final_intent_matches":sum(r["expected"]==r["analysis"]["intent"] for r in rows),
            "reference_hits":sum(r["reference_hit"] for r in rows)
        },ensure_ascii=False,indent=2))
