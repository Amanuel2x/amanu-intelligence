"""swe_review.py <tasks> : blind review of the first run of each task in final.jsonl. Rebuilds each fix from the logs, checks it by grading it again, then asks Sonnet."""
import sys,re,random,shutil,concurrent.futures as cf,collections as C
from swe_lib import *
for k in [k for k in os.environ if k.startswith(("AMANU_","GATEGUARD","ECC_","CLAUDE_CODE_SUBAGENT"))]: del os.environ[k]
R={(r["task"],r["arm"]):r for r in map(json.loads,open("final.jsonl")) if r["n"]==0}; ARMS=["new","ponytail","none"]
def rebuild(i,arm):
    t=ALL[i]; d=f"{B}/runs/blind-{arm}-{i}"; checkout(t,d); err=set(); E=[]
    for l in open(f"logs/final-{arm}-{i}-0.jsonl"):
        try:m=json.loads(l)
        except Exception:continue
        c=(m.get("message") or {}).get("content")
        if not isinstance(c,list):continue
        for b in c:
            if b.get("type")=="tool_use" and b["name"] in("Edit","Write","Bash"):E.append(b)
            if b.get("type")=="tool_result" and b.get("is_error"):err.add(b["tool_use_id"])
    bad=False; env={**os.environ,"PATH":f"{B}/bin:"+os.environ["PATH"]}; old=f"{B}/runs/final-{arm}-{i}-0"
    for b in E:
        x=b["input"]
        if b["name"]=="Bash":
            c=x.get("command","")
            if re.search(r"<<|sed -i|perl -[pi]|write_text|\.write\(|git (checkout|restore|apply)|>>? *[^ &]*(tests|docs|django|sympy)/",c) and "git stash" not in c: subprocess.run(["bash","-c",c.replace(old,d)],cwd=d,env=env,capture_output=True,timeout=300,stdin=subprocess.DEVNULL)
            elif "git stash" in c and re.search(r"<<|sed -i",c): bad=True
            continue
        if b["id"] in err or "/runs/" not in x["file_path"]:continue
        p=d+"/"+x["file_path"].split("/runs/")[1].split("/",1)[1]; os.makedirs(os.path.dirname(p),exist_ok=True)
        if b["name"]=="Write":open(p,"w").write(x["content"]);continue
        s=open(p).read() if os.path.exists(p) else ""
        if x["old_string"] not in s: bad=True;continue
        open(p,"w").write(s.replace(x["old_string"],x["new_string"],-1 if x.get("replace_all") else 1))
    subprocess.run("git add -A",shell=True,cwd=d); diff=subprocess.run(["git","diff","--cached"],cwd=d,capture_output=True,text=True).stdout; diff=re.sub(r"(?i)\bponytail:?\s*","",diff)
    same=grade(t,d)==bool(R[i,arm]["ok"]); shutil.rmtree(d,ignore_errors=True); return diff,same and not bad,bad
def one(i):
    P={a:rebuild(i,a) for a in ARMS}; row={"task":i,"diffs":{a:P[a][0] for a in ARMS},"same":all(P[a][1] for a in ARMS),"shell":[a for a in ARMS if P[a][2]]}
    o=ARMS[:]; random.Random(i).shuffle(o); row["order"]=o
    q="Three developers each fixed the same issue in "+ALL[i]["repo"]+". Review the three diffs as the maintainer who would merge one.\n\n<issue>\n"+ALL[i]["problem_statement"]+"\n</issue>\n\n"+"\n\n".join(f"<diff_{k}>\n{P[a][0][:20000] or '(no change)'}\n</diff_{k}>" for k,a in zip("ABC",o))+'\n\nScore each from 1 to 10 twice. "code" is the fix alone: correct, at the root cause, clear, no larger than needed. "tests" is the tests it adds: would they catch the bug coming back, and are they clear. No tests is 1. Equal work gets equal scores. Reply with only JSON like {"A":{"code":5,"tests":5},"B":{"code":5,"tests":5},"C":{"code":5,"tests":5}}.'
    w=B+"/runs/reviewer"; os.makedirs(w,exist_ok=True)
    r=json.loads(subprocess.run(["claude","-p","--model","sonnet","--setting-sources","project","--strict-mcp-config","--tools","","--output-format","json"],input=q,cwd=w,capture_output=True,text=True,timeout=600).stdout)
    if isinstance(r,list): r=[x for x in r if x.get("type")=="result"][-1]
    j=json.loads(re.search(r"\{.*\}",r["result"],re.S)[0]); row["score"]={a:j[k] for k,a in zip("ABC",o)}; row["usd"]=r["total_cost_usd"]
    open("review.jsonl","a").write(json.dumps(row)+"\n")
ids=sorted({k[0] for k in R})[:int(sys.argv[1])]; done={json.loads(l)["task"] for l in open("review.jsonl")} if os.path.exists("review.jsonl") else set()
with cf.ThreadPoolExecutor(8) as ex:
    for i,f in [(i,ex.submit(one,i)) for i in ids if i not in done]:
        try:f.result()
        except Exception as e:print("failed",i,repr(e)[:200])
V=[json.loads(l) for l in open("review.jsonl")]; print(len(V),"reviewed, rebuilt to the same grade",sum(v["same"] for v in V),"| an edit did not apply",C.Counter(a for v in V for a in v["shell"]),"| $%.2f"%sum(v["usd"] for v in V))
V=[v for v in V if v["same"]]; random.seed(1)
for m in("code","tests"):
    print(m,{a:round(sum(v["score"][a][m] for v in V)/len(V),2) for a in ARMS})
    for a,b in(("new","ponytail"),("new","none"),("ponytail","none")):
        D=[v["score"][a][m]-v["score"][b][m] for v in V]; S=sorted(sum(random.choices(D,k=len(D)))/len(D) for _ in range(20000))
        print(f"  {a}-{b} {sum(D)/len(D):+.2f} [{S[500]:+.2f}, {S[19500]:+.2f}] better {sum(x>0 for x in D)} same {sum(x==0 for x in D)} worse {sum(x<0 for x in D)}")
print("by position",{k:round(sum(v["score"][v["order"][n]]["code"] for v in V)/len(V),2) for n,k in enumerate("ABC")})
