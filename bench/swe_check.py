import json,random,shutil,sys,concurrent.futures as cf
from swe_lib import *
def go(i):
    t=ALL[i]; d=f"{B}/check/{i}"
    try:
        checkout(t,d); 
        if not patch(d,t["test_patch"]): return i,"test patch"
        r=tests(t,d); F,P=json.loads(t["FAIL_TO_PASS"]),json.loads(t["PASS_TO_PASS"])
        if any(r.get(n) for n in F): return i,"passes before the fix"
        if not patch(d,t["patch"]): return i,"gold patch"
        r=tests(t,d); miss=[n for n in F+P if not r.get(n)]
        return i,"ok" if not miss else f"{len(miss)} of {len(F+P)} not passing, {miss[0][:80]!r}"
    except Exception as e: return i,repr(e)[:100]
    finally: shutil.rmtree(d,ignore_errors=True)
ids=sorted(i for i,t in ALL.items() if t["repo"]=="django/django" and t["version"] in("4.0","4.1","4.2") or t["repo"]=="sympy/sympy" and t["version"] in("1.7","1.8","1.9","1.10","1.11","1.12"))
random.Random(2026).shuffle(ids); a,b=int(sys.argv[1]),int(sys.argv[2])
with cf.ThreadPoolExecutor(4) as ex:
    for i,why in ex.map(go,ids[a:b]): print(i,ALL[i]["version"],why,flush=True)
print("of",len(ids))
