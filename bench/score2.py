"""score2.py results/swe-2.0  the numbers plan-2.0.md asks for. A run with no cost counts as unsolved, as the plan says.
The first scoring counted three such runs as solved. The saved rows have tool names only, so test runs show as 0."""
import json,os,sys,random,collections as C
B=os.path.dirname(os.path.abspath(__file__))
T=C.defaultdict(dict)
for l in open(f"{B}/{sys.argv[1]}.jsonl"):
    r=json.loads(l);r.setdefault("calls",[[x,""] for x in r.get("tools",[])]);r["ok"]=r["ok"] and r["usd"] is not None;T[r["task"]][r["arm"]]=r
arms=["none","rules","recall","recall+rules","full","full+check","sonnet:none"]; ids=[i for i in T if all(a in T[i] for a in arms)]
random.seed(1); bs=[random.choices(ids,k=len(ids)) for _ in range(5000)]; S=lambda a,b,k="ok":sum((T[i][a].get(k) or 0) for i in b)
TEST=("runtests","bin/test","pytest"); n=len(ids)
def ci(f,u=""):
    x=sorted(f(b) for b in bs); return f"{f(ids):+.1f}{u} [{x[125]:+.1f}, {x[-126]:+.1f}]"
print(n,"tasks with every arm")
print(f"{'arm':13} solved   $/task  $/solve calls tests   s    out-tok   in-tok")
for a in arms:
    c=[T[i][a]["calls"] for i in ids]; s=S(a,ids); u=S(a,ids,"usd")
    print(f"{a:13} {s:3} {100*s/n:3.0f}% {u/n:7.4f} {u/max(1,s):8.4f} {sum(map(len,c))/n:5.1f} {sum(any(w in x[1] for w in TEST) for y in c for x in y)/n:5.1f} {S(a,ids,'s')/n:4.0f} {S(a,ids,'out')/n:8.0f} {S(a,ids,'in')/n:9.0f}  no cost {sum(T[i][a]['usd'] is None for i in ids)}")
def pair(a,b): print(f"{a} vs {b}: solved, points {ci(lambda x:100*(S(a,x)-S(b,x))/n)} | $/task {ci(lambda x:100*(S(a,x,'usd')/S(b,x,'usd')-1),'%')} | $/solve {ci(lambda x:100*(S(a,x,'usd')/max(1,S(a,x))/(S(b,x,'usd')/max(1,S(b,x)))-1),'%')} | time {ci(lambda x:100*(S(a,x,'s')/S(b,x,'s')-1),'%')}")
for a in arms[1:-1]: pair(a,"none")
pair("full+check","sonnet:none"); pair("full+check","full")
R=[(T[i]["full+check"],(T[i]["full+check"].get("check") or [None])[-1]) for i in ids]; t=C.Counter((c["verdict"] if c else "no check","right" if r["ok_first"] else "wrong") for r,c in R); print("verdict by first version",dict(t))
print("hand-off",dict(C.Counter((("right" if r["ok_first"] else "wrong")+" -> "+("right" if r["ok"] else "wrong"),c["fix"]) for r,c in R if c and c["verdict"]=="rejected")))
k=[c for _,c in R if c]; print("check: mean $",round(sum(c["usd"] for c in k)/max(1,len(k)),4),"mean s",round(sum(c["seconds"] for c in k)/max(1,len(k)),1),"| peeked",sum(r["peek"] for i in ids for r in T[i].values()))
