import json,urllib.request,collections
rows=[]
for o in range(0,500,100):
    u=f"https://datasets-server.huggingface.co/rows?dataset=princeton-nlp%2FSWE-bench_Verified&config=default&split=test&offset={o}&length=100"
    rows+=[r["row"] for r in json.load(urllib.request.urlopen(u,timeout=60))["rows"]]
json.dump(rows,open("verified.json","w")); print(len(rows),collections.Counter(r["repo"] for r in rows))
print(sorted(collections.Counter((r["repo"].split("/")[1],r["version"]) for r in rows if r["repo"] in("django/django","sympy/sympy")).items()))
