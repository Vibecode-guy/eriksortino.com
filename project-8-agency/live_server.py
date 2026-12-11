"""Private interview server. Run locally; do not expose directly to the internet."""
import os, json, hmac, time, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.request import Request, urlopen
from pathlib import Path
KEY=os.environ.get("OPENAI_API_KEY","")
TOKEN=os.environ.get("AGENCY_DEMO_TOKEN","")
MODEL=os.environ.get("AGENCY_OPENAI_MODEL","gpt-4.1-mini")
LOCK=threading.Lock()
CALLS=[]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(Path(__file__).parent),**kwargs)
    def do_POST(self):
        def reply(status,data):
            raw=json.dumps(data).encode()
            self.send_response(status); self.send_header("Content-Type","application/json"); self.send_header("Cache-Control","no-store"); self.end_headers(); self.wfile.write(raw)
        if self.path!="/api/chat": return reply(404,{"error":"Not found"})
        if not KEY or not TOKEN: return reply(503,{"error":"Live mode not configured"})
        if not hmac.compare_digest(self.headers.get("Authorization","").encode(),("Bearer "+TOKEN).encode()): return reply(401,{"error":"Unauthorized"})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=8192: return reply(400,{"error":"Invalid request size"})
            prompt=json.loads(self.rfile.read(n)).get("prompt","")
            if not isinstance(prompt,str) or not 0<len(prompt.strip())<=1000: return reply(400,{"error":"Invalid prompt"})
        except (ValueError,AttributeError): return reply(400,{"error":"Invalid JSON"})
        with LOCK:
            now=time.monotonic()
            CALLS[:]=[t for t in CALLS if now-t<3600]
            if len(CALLS)>=20: return reply(429,{"error":"Hourly demo limit reached"})
            CALLS.append(now)
        try:
            payload={"model":MODEL,"input":prompt,"max_output_tokens":350,"store":False}
            req=Request("https://api.openai.com/v1/responses",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+KEY,"Content-Type":"application/json"})
            with urlopen(req,timeout=40) as res: data=json.load(res)
            answer="\n".join(c["text"] for item in data.get("output",[]) for c in item.get("content",[]) if c.get("type")=="output_text")
            if not answer: return reply(502,{"error":"No text response"})
            return reply(200,{"answer":answer,"model":data.get("model",MODEL),"source":"cloud"})
        except Exception: return reply(502,{"error":"Cloud inference unavailable"})
if __name__=="__main__":
    ThreadingHTTPServer(("127.0.0.1",8765),Handler).serve_forever()
