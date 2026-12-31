import json,random,collections as C
T=C.defaultdict(dict);R=[json.loads(l) for l in open('results/swe-2.0-default.jsonl')]
for r in R:T[r['task']][r['arm']]=r
A=['none','rules','lean','nobrief','noskills'];ids=[t for t in T if len(T[t])==5];n=len(ids)
print(len(R),n,C.Counter((r['arm'],r['end']) for r in R if r['end']!='success'),'peek',sum(r['peek'] for r in R))
ok=lambda a,x:sum(T[t][a]['ok'] and T[t][a]['usd'] is not None for t in x);S=lambda a,x,k:sum(T[t][a][k] or 0 for t in x)
for a in A:print(f"{a:9}{ok(a,ids):3}/{n} ${S(a,ids,'usd')/n:.4f}/try ${S(a,ids,'usd')/ok(a,ids):.4f}/solve calls {sum(len(T[t][a]['tools']) for t in ids)/n:.1f} s {S(a,ids,'s')/n:.0f} out {S(a,ids,'out')/n:.0f} in {S(a,ids,'in')/n:.0f}")
random.seed(1);bs=[random.choices(ids,k=n) for _ in range(5000)]
def ci(f):
    v=sorted(map(f,bs));return f"{f(ids):+.1f} [{v[125]:+.1f}, {v[-126]:+.1f}]"
for a,b in(('rules','none'),('lean','none'),('lean','rules'),('nobrief','none'),('noskills','none'),('nobrief','lean'),('noskills','lean')):
    print(a,'vs',b,'| solved pts',ci(lambda x:100*(ok(a,x)-ok(b,x))/n),'| $/try',ci(lambda x:100*(S(a,x,'usd')/S(b,x,'usd')-1)),'| $/solve',ci(lambda x:100*(S(a,x,'usd')/ok(a,x)/(S(b,x,'usd')/ok(b,x))-1)))
