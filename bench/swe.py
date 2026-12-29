"""swe.py <label> <tasks> <repeats> <model> arm=plugin_dir ...   (arm=- means no plugin). Arms run interleaved, the same tasks for each."""
import sys,time,random,threading,concurrent.futures as cf
from swe_lib import *
label,n,reps,model,*arms=sys.argv[1:]; arms=dict(a.split("=",1) for a in arms); lock=threading.Lock()
for k in [k for k in os.environ if k.startswith(("AMANU_","GATEGUARD","ECC_","CLAUDE_CODE_SUBAGENT"))]: del os.environ[k]
ids=sorted(l.split()[0] for l in open(B+"/"+os.environ.get("TASKS","swe-valid.txt")) if l.rstrip().endswith(" ok")); random.Random(55).shuffle(ids); a,_,b=n.partition(":"); ids=ids[int(a):int(b)]
TOOLS=["Bash","Read","Edit","Write","Grep","Glob","Agent","Skill","mcp__amanu-intelligence__recall"]
def go(x):
    n,i,arm=x; t=ALL[i]; d=f"{B}/runs/{label}-{arm}-{i}-{n}"; checkout(t,d); extra=[]
    if arms[arm]!="-":
        extra=["--plugin-dir",arms[arm]]
        if os.path.exists(arms[arm]+"/amanu/recall.py"): # a repo in daily use already has its index
            for _ in range(2): subprocess.run(["python3",arms[arm]+"/amanu/recall.py","query","warm up","--root",d],capture_output=True,timeout=120)
    how="python tests/runtests.py <module>" if "django" in i else "python bin/test <file>"
    env={**os.environ,"PATH":f"{B}/bin:"+os.environ["PATH"]}; t0=time.time()
    try:o=subprocess.run(["claude","-p",f"{t['problem_statement']}\n\nPlease fix this issue in this repo. Run tests with `{how}`. Use `python`, not `python3`.","--model",model,"--setting-sources","project","--strict-mcp-config","--permission-mode","acceptEdits","--allowedTools",*TOOLS,"--output-format","stream-json","--verbose","--max-budget-usd","3",*extra],cwd=d,env=env,capture_output=True,text=True,timeout=1200).stdout
    except subprocess.TimeoutExpired as e:o=(e.stdout or b"").decode()
    s=round(time.time()-t0,1); r={};calls=[]
    for l in o.splitlines():
        try:m=json.loads(l)
        except Exception:continue
        if m.get("type")=="assistant":
            for b in m["message"]["content"]:
                if b.get("type")=="tool_use":calls.append([b["name"].split("__")[-1],str(b["input"].get("command") or b["input"].get("questions") or b["input"].get("exact") or b["input"].get("file_path") or b["input"])[:300]])
        if m.get("type")=="result":r=m
    os.makedirs(B+"/logs",exist_ok=True); open(f"{B}/logs/{label}-{arm}-{i}-{n}.jsonl","w").write(o); u=r.get("usage",{})
    row={"arm":arm,"task":i,"n":n,"set":"swe","ok":grade(t,d),"usd":r.get("total_cost_usd"),"s":s,"turns":r.get("num_turns"),"out":u.get("output_tokens"),"end":r.get("subtype"),"peek":any(w in c[1] for c in calls for w in("github.com","django.git","sympy.git","verified.json")),"calls":calls}
    with lock: open(f"{B}/{label}.jsonl","a").write(json.dumps(row)+"\n")
    subprocess.run(["rm","-rf",d])
if __name__=="__main__":
    jobs=[(k,i,a) for k in range(int(reps)) for i in ids for a in arms]
    with cf.ThreadPoolExecutor(8) as ex:
        for f in [ex.submit(go,j) for j in jobs]:
            try:f.result()
            except Exception as e:print("run failed",repr(e)[:200])
    print("done",len(jobs))
