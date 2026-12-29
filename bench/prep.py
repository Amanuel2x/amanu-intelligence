"""Writes a bug report per task with a separate model, then takes the grading tests out of the copy Claude sees."""
import ast,glob,json,os,random,re,subprocess,tempfile,concurrent.futures as cf
B=os.path.dirname(os.path.abspath(__file__)); T=json.load(open(B+"/tasks.json"))
def report(t):
    name=t["module"].split("/")[-1].replace("__init__",t["module"].split("/")[0])
    ask=f"""Below is failing test output from a Python library. Write the bug report a developer who uses the library would send to its maintainers, in 2 to 4 sentences. Say what they called, what they got and what they expected, with one concrete input and output. Do not mention tests, a cause, a line, a file name, or the name of any internal function. Public functions and classes are fine. Reply with the report only.

{t['evidence']}"""
    o=subprocess.run(["claude","-p",ask,"--model","sonnet","--setting-sources","project","--strict-mcp-config","--tools","","--output-format","json","--no-session-persistence"],cwd=tempfile.gettempdir(),capture_output=True,text=True,timeout=90).stdout
    return json.loads(o)["result"].strip()
def hide(t):
    d=f"{B}/work/{t['id']:02}"; names={m for m,_ in t["failing"]}
    base=f"{d}/Lib/test/{t['test']}"; files=[base+".py"] if os.path.isfile(base+".py") else glob.glob(base+"/**/*.py",recursive=True)
    for f in files:
        s=open(f,encoding="utf-8",errors="surrogateescape").read(); L=s.split("\n"); cut=[]
        try: tree=ast.parse(s)
        except (SyntaxError,ValueError): continue
        for c in ast.walk(tree):
            if isinstance(c,ast.ClassDef):
                for n in c.body:
                    if isinstance(n,ast.FunctionDef) and n.name in names: cut.append((min([n.lineno]+[x.lineno for x in n.decorator_list])-1,n.end_lineno,n.col_offset))
        for a,b,col in sorted(cut,reverse=True): L[a:b]=[" "*col+"pass"]
        if cut: open(f,"w",encoding="utf-8",errors="surrogateescape").write("\n".join(L))
    subprocess.run("find . -name __pycache__ -prune -exec true {} + ; git init -q && git add -A && git -c user.name=dev -c user.email=dev@example.com commit -qm 'Import library'",shell=True,cwd=d,check=True)
with cf.ThreadPoolExecutor(8) as ex:
    for t,r in zip(T,ex.map(report,T)): t["report"]=r
    list(ex.map(hide,T))
r=random.Random(7); ids=[t["id"] for t in T]; r.shuffle(ids)
for t in T: t["set"]="tune" if t["id"] in ids[:12] else "sealed"
json.dump(T,open(B+"/tasks.json","w"),indent=1)
for t in T:
    if t["set"]=="tune": print(t["id"],t["module"],"|",t["report"][:330],"\n")
print("sealed",[t["id"] for t in T if t["set"]=="sealed"])
