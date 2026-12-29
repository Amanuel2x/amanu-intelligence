"""run.py <label> <set> <repeats> <model> arm=plugin_dir ...   (arm=- means no plugin). Arms run interleaved."""
import json,os,re,shutil,subprocess,sys,time,threading,concurrent.futures as cf
B=os.path.dirname(os.path.abspath(__file__)); PY=sys.executable
label,which,reps,model,*arms=sys.argv[1:]; arms=dict(a.split("=",1) for a in arms); T={t["id"]:t for t in json.load(open(B+"/tasks.json"))}
for k in [k for k in os.environ if k.startswith(("AMANU_","GATEGUARD","ECC_","CLAUDE_CODE_SUBAGENT"))]: del os.environ[k]
OUT=f"{B}/{label}.jsonl"; lock=threading.Lock(); TOOLS=["Bash","Read","Edit","Write","Grep","Glob","Agent","Skill","mcp__amanu-intelligence__recall"]
def grade(d,t):
    """The official tests, put back over whatever Claude left."""
    subprocess.run(["rm","-r",f"{d}/Lib/test"]); subprocess.run(["cp","-Rc",f"{B}/clean/Lib/test",f"{d}/Lib/test"])
    try:p=subprocess.run([PY,"-m","unittest","test."+t["test"]],cwd=d,env={**os.environ,"PYTHONPATH":d+"/Lib","PYTHONDONTWRITEBYTECODE":"1"},capture_output=True,text=True,timeout=120)
    except subprocess.TimeoutExpired:return False
    return p.returncode==0
def go(x):
    n,i,arm=x; t=T[i]; d=f"{B}/runs/{label}-{arm}-{i:02}-{n}"; os.makedirs(B+"/runs",exist_ok=True); subprocess.run(["cp","-Rc",f"{B}/work/{i:02}",d],check=True)
    extra=[]
    if arms[arm]!="-":
        extra=["--plugin-dir",arms[arm]]
        if os.path.exists(arms[arm]+"/amanu/recall.py"): # a repo in daily use already has its index
            for _ in range(2): subprocess.run(["python3",arms[arm]+"/amanu/recall.py","query","warm up","--root",d],capture_output=True,timeout=60)
    t0=time.time()
    try:o=subprocess.run(["claude","-p",t.get("ask") or t["report"]+"\n\nPlease fix this.","--model",model,"--setting-sources","project","--strict-mcp-config","--permission-mode","acceptEdits","--allowedTools",*TOOLS,"--output-format","stream-json","--verbose","--max-budget-usd","2",*extra],cwd=d,capture_output=True,text=True,timeout=600).stdout
    except subprocess.TimeoutExpired as e:o=(e.stdout or b"").decode()
    r={};calls=[]
    for l in o.splitlines():
        try:m=json.loads(l)
        except Exception:continue
        if m.get("type")=="assistant":
            for b in m["message"]["content"]:
                if b.get("type")=="tool_use":calls.append([b["name"].split("__")[-1],str(b["input"].get("command") or b["input"].get("questions") or b["input"].get("exact") or b["input"].get("file_path") or b["input"])[:300]])
        if m.get("type")=="result":r=m
    u=r.get("usage",{}); os.makedirs(B+"/logs",exist_ok=True); open(f"{B}/logs/{label}-{arm}-{i:02}-{n}.jsonl","w").write(o)
    row={"arm":arm,"task":i,"n":n,"set":t["set"],"ok":all(w in str(r.get("result")) for w in t["want"]) if t["set"]=="find" else grade(d,t),"usd":r.get("total_cost_usd"),"s":round(time.time()-t0,1),"turns":r.get("num_turns"),"out":u.get("output_tokens"),"ctx":sum(u.get(k,0) for k in("input_tokens","cache_read_input_tokens","cache_creation_input_tokens")),"end":r.get("subtype"),"peek":any("python@3.14" in c[1] and re.search(r"diff|/lib/python3\.14/\w+",c[1]) is not None for c in calls),"calls":calls}
    with lock: open(OUT,"a").write(json.dumps(row)+"\n")
    subprocess.run(["rm","-r",d])
jobs=[(n,i,a) for n in range(int(reps)) for i,t in T.items() if which=="all" or t["set"] in which.split(",") or str(i) in which.split(",") for a in arms]
with cf.ThreadPoolExecutor(8) as ex:
    for f in [ex.submit(go,j) for j in jobs]:
        try:f.result()
        except Exception as e:print("run failed",repr(e)[:200])
print("done",len(jobs))
