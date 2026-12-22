import json
import os
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend import app
from backend.farm import demo
from backend.adviser import retrieve, DOCUMENTS
from backend.language import analyze

class Tests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        old = app.DB
        app.DB = Path(directory.name)/"test.sqlite"
        self.addCleanup(setattr, app, "DB", old)
        app.attempts.clear()
        self.api = TestClient(app.app)
        self.api.__enter__()
        self.addCleanup(self.api.__exit__,None,None,None)

    def register(self, name="a"):
        data = dict(name=name,email=name+"@example.org",password="onlyATest123")
        r = self.api.post("/api/signup",json=data)
        self.assertEqual(r.status_code,200)
        return data

    def test_auth_and_history_isolation(self):
        self.assertEqual(self.api.get("/api/me").status_code,401)
        data=self.register()
        self.assertEqual(self.api.post("/api/signup",json=data).status_code,409)
        self.assertIsNone(self.api.get("/api/me").json()["farm"])
        farm=demo().model_dump(mode="json")
        self.assertEqual(self.api.put("/api/farm?revision=0",json=farm).status_code,200)
        self.assertEqual(self.api.put("/api/farm?revision=0",json=farm).status_code,409)
        with patch("backend.adviser.analyze",return_value=dict(intent="irrigation",entities=["paddy"],normalized="water paddy")),patch("backend.adviser.generate",return_value=dict(answer="test")) as gen:
            turn=self.api.post("/api/ask",json=dict(question="water paddy",language="en",compare=True)).json()
            self.assertEqual(gen.call_count,2)
            enhanced=gen.call_args_list[0].args[0]
            baseline=gen.call_args_list[1].args[0]
            self.assertEqual(enhanced["farm"],baseline["farm"])
            self.assertEqual(enhanced["farm"]["entries"],farm["entries"])
            self.assertNotIn("references",baseline)
            self.assertIn("KB-PAD-023",[r["id"] for r in turn["references"]])
            self.assertNotIn("password",str(enhanced))
        self.api.post("/api/logout")
        self.assertEqual(self.api.get("/api/me").status_code,401)
        self.register("b")
        self.assertEqual(self.api.get("/api/me").json()["history"],[])
        self.assertIsNone(self.api.get("/api/me").json()["farm"])
        self.api.post("/api/logout")
        self.assertEqual(self.api.post("/api/login",json={**data,"password":"incorrect!"}).status_code,401)
        self.assertEqual(self.api.post("/api/login",json=data).status_code,200)
        self.assertEqual(self.api.get("/api/me").json()["history"],[turn])
        self.assertEqual(self.api.get("/api/me").json()["farm"],farm)
        self.api.delete("/api/history")
        self.assertEqual(self.api.get("/api/me").json()["history"],[])

    def test_invalid_records(self):
        self.register()
        invalid_date=demo().model_dump(mode="json")
        invalid_date["entries"][0]["on"]="2000-01-01"
        self.assertEqual(self.api.put("/api/farm?revision=0",json=invalid_date).status_code,422)
        for update in [{"area":1},{"crops":[]},{"entries":[{"id":"x"}]}]:
            body={**demo().model_dump(mode="json"),**update}
            self.assertEqual(self.api.put("/api/farm?revision=0",json=body).status_code,422)
        self.assertEqual(self.api.post("/api/speech?lang=hi",content=b"xxx",headers={"Content-Type":"application/octet-stream"}).status_code,400)

    def test_scheme_directory_uses_saved_location(self):
        for method in (self.api.get, self.api.post):
            self.assertEqual(method("/api/schemes").status_code,401)
        self.register()
        self.assertEqual(self.api.get("/api/schemes").status_code,400)
        self.assertEqual(self.api.post("/api/schemes").status_code,400)
        farm=demo().model_dump(mode="json")
        for revision,(state,expected) in enumerate([
            ("Karnataka", {"ka-krishi"}), ("Madhya Pradesh", {"mp-kalyan","mp-irrigation"}),
            ("M.P.", {"mp-kalyan","mp-irrigation"}), ("Kerala",set())
        ]):
            farm["state"]=state
            self.assertEqual(self.api.put(f"/api/farm?revision={revision}",json=farm).status_code,200)
            rows=self.api.get("/api/schemes").json()["schemes"]
            self.assertEqual({s["id"] for s in rows},expected | {"pm-kisan","pmfby","soil"})
            self.assertTrue(all(s["name"] and s["detail"] and s["url"].startswith("https://") for s in rows))

    @patch.dict(os.environ, GEMINI_API_KEY="test-key")
    @patch("backend.schemes.httpx.post")
    def test_scheme_suggestions_are_separate_and_private(self, post):
        self.api.post("/api/demo")
        answer={"checks":[{"id":"pmfby","question":"Is paddy covered in Mandya?"},
                          {"id":"mp-kalyan","question":"This scheme is from another state."}],
                "local":[{"name":"Local example","detail":"Check district coverage.",
                          "url":"https://example.org/"},
                         {"name":"Other example","detail":"Browse https://example.org/"}]}
        post.return_value.json.return_value={"candidates":[{"content":{"parts":[{"text":json.dumps(answer)}]}}]}
        result=self.api.post("/api/schemes",json={"state":"Madhya Pradesh"}).json()["guidance"]
        self.assertEqual(result["checks"],{"pmfby":"Is paddy covered in Mandya?"})
        self.assertEqual(result["local"],[{"name":"Local example","detail":"Check district coverage."}])
        sent=json.loads(post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"])
        self.assertEqual(sent["district"],"Mandya")
        self.assertEqual(sent["state"],"Karnataka")
        self.assertIn("Paddy",sent["crops"])
        self.assertFalse({"name","entries","email","notes","password"} & sent.keys())
        self.assertNotIn("Ravi Kumar",str(sent))
        self.assertEqual(self.api.get("/api/me").json()["history"],[])
        post.return_value.json.return_value={"candidates":[]}
        self.assertIsNone(self.api.post("/api/schemes").json()["guidance"])
        with patch.dict(os.environ, GEMINI_API_KEY=""):
            self.assertIsNone(self.api.post("/api/schemes").json()["guidance"])
            self.assertTrue(self.api.get("/api/schemes").json()["schemes"])
        self.assertEqual(post.call_count,2)

    def test_profile_updates_are_used_in_next_answer(self):
        self.register()
        body=demo().model_dump(mode="json")
        for revision in range(2):
            body["water"]=["River","Canal"][revision]
            body["entries"][0]["amount"]=f"{revision+1} tonnes"
            self.assertEqual(self.api.put("/api/farm?revision="+str(revision),json=body).status_code,200)
            with patch("backend.adviser.analyze",return_value=dict(intent="nutrition",entities=["paddy"],normalized="fertilizer")),patch("backend.adviser.generate",return_value=dict(answer="test")) as generate:
                self.api.post("/api/ask",json=dict(question="fertilizer",language="kn"))
                payload,lang=generate.call_args.args
                self.assertEqual(lang,"kn")
                self.assertEqual(payload["farm"]["water"],body["water"])
                self.assertEqual(payload["farm"]["entries"],body["entries"])
                self.assertEqual(len(payload["recent_turns"]),revision)

    @patch("backend.language.MODELS",Path("nonexistent"))
    def test_multilingual_retrieval_without_models(self):
        farm=demo()
        for query in ["  paddy  water??", "ಭತ್ತಕ್ಕೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?", "धान को पानी कब दें?"]:
            nlu=analyze(query,farm)
            self.assertEqual(nlu["intent"],"irrigation")
            docs=retrieve(nlu,farm)
            self.assertTrue(docs)
            self.assertTrue(all(d["crop"]=="paddy" for d in docs))
        self.assertFalse(retrieve(analyze("water wheat",farm),farm))
        self.assertFalse(any("KB-PAD-048"==d["id"] for d in DOCUMENTS))
