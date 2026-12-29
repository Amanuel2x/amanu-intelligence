"""score.py <file.jsonl...> <base> : each arm against base, paired by task, with a 95% interval from resampling tasks."""
import json,random,statistics as st,sys,collections
*F,base=sys.argv[1:]; R=[json.loads(l) for f in F for l in open(f)]; R=[r for r in R if r["usd"]]
A=list(dict.fromkeys(r["arm"] for r in R)); by=collections.defaultdict(lambda:collections.defaultdict(list))
for r in R: by[r["arm"]][r["task"]].append(r)
tot=lambda arm,ts,k:sum(st.mean(x[k] for x in by[arm][t]) for t in ts)
print(f"{'arm':10} runs solved  $/run  $/solved  sec turns out-tok peeks")
for a in A:
    x=[r for r in R if r["arm"]==a]; ok=sum(r["ok"] for r in x); print(f"{a:10} {len(x):4} {ok:3}/{len(x):<3} {st.mean(r['usd'] for r in x):.4f}  {sum(r['usd'] for r in x)/max(1,ok):.4f} {st.mean(r['s'] for r in x):5.0f} {st.mean(r['turns'] for r in x):5.1f} {st.mean(r['out'] for r in x):6.0f}   {sum(r['peek'] for r in x)}")
for a in A:
    if a==base: continue
    ts=[t for t in by[a] if t in by[base]]; q=random.Random(1)
    for k,name in(("usd","cost"),("s","time"),("turns","turns")):
        d=[]
        for _ in range(4000): s=q.choices(ts,k=len(ts)); d.append(100*(tot(a,s,k)/tot(base,s,k)-1))
        d.sort(); print(f"  {a} vs {base}  {name:5} {100*(tot(a,ts,k)/tot(base,ts,k)-1):+.0f}%  [{d[100]:+.0f}, {d[3899]:+.0f}]  {'clear' if d[100]*d[3899]>0 else 'not clear'}")
