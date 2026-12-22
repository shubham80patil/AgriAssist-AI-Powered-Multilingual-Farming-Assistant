# AgriAssist

A local React + FastAPI project for personalised farm advice. The interface includes individual accounts, crop and nutrient records, a farm log and a multilingual assistant. All dates use India time. Area is measured in acres.

## Run on this computer

From the project root in PowerShell, run `npm start` and open [AgriAssist](http://127.0.0.1:8000). Use **Explore demo farm** for a temporary fictional farm, or create your own account. Stop the server with Ctrl+C in the terminal where you launched it. If the address is already in use, check whether the app is already running before starting a second instance.

After changing React or CSS, run `npm run build` and refresh. Restart the server after Python or environment changes. For hot reload of UI edits, run `npm run dev` in another terminal while the API runs on port 8000.

## Set up another machine

Use Python 3.10 and Node 24 as tested. A CPU works. Allow around 4.1 GB for model files plus room for packages, including PyTorch. The repository includes the processed paddy dataset from the team's [AgriAssist Knowledge Base](https://github.com/Tejas2913/agriassist-knowledge-base) at `Knowledge Base/data/processed/paddy_knowledge_base.json`. A normal clone includes the data the app needs.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
npm ci
Copy-Item .env.example .env
python install_models.py
npm run build
npm start
```

On a fresh install, edit the new .env file to add a Gemini key before starting. Never overwrite your existing .env. The default model is gemini-3.5-flash. Override it with GEMINI_MODEL in .env if needed. Do not share .env, farms.sqlite or its associated files. Rotate exposed keys in Google AI Studio.

The installer fetches pinned inference files and model cards directly into models. It checks file sizes and LFS SHA-256 values and can resume interrupted transfers. Run `python install_models.py kn hi` to install only Kannada and Hindi. No runtime model downloads, Hugging Face cache or persistent in-memory model instances are used. Loading per request increases latency. Without a local model the app labels the missing stage. Gemini requires internet access and a working quota.

## Five-minute demonstration

1. Create an account. Save the village, district, state, water source, soil, area, preferred assistant language and crop count. For each plot enter crop, variety, acres, planting date, irrigation and notes. Zero crops is supported.
2. Add a dated fertilizer application under **Nutrients**. Select the crop, enter a quantity with units and explain why it was applied. Use **Farm log** for irrigation and observations. Click an entry to edit it.
3. Ask **What did I last apply to my tomato crop, and why?** Change the record and ask again. The server rebuilds the farm context on every question.
4. Try **When should I water my maize?** on the demo farm. Expand **How this answer was prepared**. Inspect the normalised text, nearest example, raw IndicBERT intent, keyword-assisted intent, entities, retrieved excerpts, source IDs, timings and token count. A retrieved excerpt is evidence supplied to Gemini. The answer may use only a subset.
5. Select Hindi or Kannada, then tap the microphone in a regular desktop browser on localhost. Grant the site permission, speak for up to 29 seconds and tap stop. Review and edit the transcript before sending. Try **धान को पानी कब दें?** or **ಭತ್ತಕ್ಕೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?**. Audio is decoded locally and discarded. Read-aloud depends on browser voices.
6. **Compare Gemini alone** makes two paid/quota-counted requests. Both receive the same question, recent history and farm data. Only the enhanced request gets analysis and references. The comparison measures the combined change. It cannot attribute an improvement to IndicBERT alone.

## Government Schemes

Open **Government Schemes** below **Farm profile**. The official directory lists national schemes and includes state entries for Madhya Pradesh and Karnataka. Edit the saved location in Farm profile to change the matches. The directory works without Gemini.

Opening the page requests Gemini suggestions using the village or city, district, state, crop names and irrigation methods. The request omits names of people, contact details, activity logs and chat history. The page reuses successful suggestions while the same farm is loaded. **Refresh** makes another Gemini request. Gemini can suggest other local programmes for any state. Check the official portals or district agriculture office for eligibility and open application dates. Suggestions are not live government notices.

## Repeatable evaluation

- `npm test` runs offline API tests using a disposable SQLite database, including account separation, edit conflicts, date/area constraints, context assembly, retrieval and history. Gemini responses are mocked in these tests.
- `python evaluate.py` runs six fixed examples locally with the actual weights. During development, frozen IndicBERT matched 4/6 expected intents. It missed the Hindi harvest and Kannada nutrition cases. After keyword rules, 6/6 intents matched and 6/6 expected references appeared in the top three. These examples are a smoke test with known vocabulary. Cosine similarity is not a confidence probability.
- `python evaluate.py --case 1 --live` makes three Gemini calls on fictional farm data. Compare the baseline, baseline with retrieval, and retrieval with NLU. The latter two use identical references to isolate the effect of including NLU information in the prompt. Inspect grounding, relevance, token counts and timings separately. Omitting --case in live mode makes 18 requests.
- `python evaluate.py --language kn --audio question.wav` transcribes a mono 16-bit PCM, 16 kHz WAV up to 30 seconds. Use en, hi or kn. Compare against human transcripts from several speakers before making accuracy claims.

## Architecture and scope

- **src/** contains account access, farm forms, dashboard and chat. The sign-in screen, voice input, question suggestions and generated replies support English, Hindi and Kannada. Record management is in English. Illustrations show crop identity and are not diagnostic photos.
- **backend/app.py** serves dist and the same-origin API. Passwords use Argon2. Random HttpOnly session cookies are stored as digests in SQLite. Demo records are removed at sign-out or cleaned on a later sign-in after expiry. Regular records persist. The assistant displays up to 50 stored exchanges on reload. Clearing history deletes all stored exchanges for that user.
- **backend/farm.py** validates the farm and computes days since planting. The area check assumes separate plots, without overlapping intercropping. Remove linked log entries before deleting a crop.
- **backend/language.py** selects [Vaani Kannada](https://huggingface.co/ARTPARK-IISc/whisper-small-vaani-kannada), [Vaani Hindi](https://huggingface.co/ARTPARK-IISc/whisper-small-vaani-hindi) or [Whisper Small English](https://huggingface.co/openai/whisper-small.en). Frozen [IndicBERT v2](https://huggingface.co/ai4bharat/IndicBERTv2-MLM-only) generates mean-pooled embeddings. Cosine similarity finds the nearest multilingual intent example. Explicit keywords take priority. Entities come from dictionaries and farm names. No fine-tuning.
- **backend/adviser.py** ranks references using crop, intent and word overlap. 21 selected records come from the team's processed paddy JSON. The UAS Bengaluru translations are marked pending review. The staging data and records requiring agricultural review are excluded. Three additional references cover [tomato leaf curl](https://www.agritech.tnau.ac.in/crop_protection/tomato_diseases_6.html), [maize irrigation](https://agritech.tnau.ac.in/agriculture/agri_irrigationmgt_maize.html) and [ragi irrigation](https://www.agritech.tnau.ac.in/agriculture/agri_irrigationmgt_ragi.html). Other topics can have zero local matches.
- Gemini receives the farmer's name, farm profile, crops, dated logs and notes, question, last four successful exchanges and, in enhanced mode, NLU and up to three references. Login email, password, session cookies and microphone audio are excluded. Never put secrets in farm notes or questions.
- This is a local academic prototype. No verified live weather, price feed, email recovery or independent agronomic validation is included. Use fictional data for classroom demonstrations. Confirm treatments with a local expert. A public deployment would need HTTPS, secure cookies, consent and retention controls, abuse protection, backups and a deployment-specific host configuration.
