"""Two more sealed sets, made by script. build: a documented function loses its body. find: a question about what a function does."""
import ast,json,os,random,shutil,subprocess,tempfile,concurrent.futures as cf
import make; from make import B,M,run,bad
def funcs(p):
    s=open(p).read(); L=s.split("\n"); out=[]
    def walk(n,own):
        for c in ast.iter_child_nodes(n):
            if isinstance(c,ast.ClassDef): walk(c,own+[c.name])
            elif isinstance(c,ast.FunctionDef):
                d=ast.get_docstring(c)
                if d and len(d)>60 and not c.name.startswith("__"): out.append((".".join(own+[c.name]),c.name,c.lineno,c.body[1].lineno if len(c.body)>1 else 0,c.end_lineno,c.col_offset,d))
    walk(ast.parse(s),[]); return s,L,out
def build(x):
    i,mod=x; r=random.Random(f"build-{mod}"); d=f"{B}/work/{i}"; lib=d+"/Lib"; test=M[mod]
    shutil.rmtree(d,ignore_errors=True); subprocess.run(["cp","-Rc",B+"/clean",d],check=True)
    base=run(lib,test)
    if base is None or bad(base) or "\nOK" not in base: return None
    p=f"{lib}/{mod}.py"; s,L,F=funcs(p); F=[f for f in F if f[3] and 6<=f[4]-f[3]+1<=45]; r.shuffle(F)
    for q,name,line,a,b,col,doc in F[:5]:
        open(p,"w").write("\n".join(L[:a-1]+[" "*(col+4)+"raise NotImplementedError"]+L[b:])); out=run(lib,test)
        if out and 1<=len(bad(out))<=60:
            subprocess.run("git init -q && git add -A && git -c user.name=dev -c user.email=dev@example.com commit -qm 'Import library'",shell=True,cwd=d,check=True)
            return {"id":i,"set":"build","module":mod,"test":test,"ask":f"`{q}` in the {mod.replace('/','.').replace('.__init__','')} module is not implemented yet. Please implement it so it does what its docstring says."}
def ask(x):
    i,mod=x; r=random.Random(f"find-{mod}"); _,_,F=funcs(f"{B}/clean/Lib/{mod}.py"); q,name,line,*_,doc=r.choice(F)
    o=subprocess.run(["claude","-p",f"A function is documented like this:\n\n{doc[:700]}\n\nWrite one question a developer new to the codebase would ask to find where this is done. Describe the behaviour in plain words. Do not use the function's name `{name}` or any name from the module. One sentence, ending in a question mark, nothing else.","--model","sonnet","--setting-sources","project","--strict-mcp-config","--tools","","--output-format","json","--no-session-persistence"],cwd=tempfile.gettempdir(),capture_output=True,text=True,timeout=90).stdout
    return {"id":i,"set":"find","module":mod,"name":name,"want":[mod.split("/")[-1]+".py",name],"ask":json.loads(o)["result"].strip()+" This is about the code in this repo. Answer with the file, the function name and the line. Do not change anything."}
mods=list(M); r=random.Random(11)
with cf.ThreadPoolExecutor(8) as ex:
    b=ex.map(build,[(100+i,m) for i,m in enumerate(r.sample(mods,24))]); extra=["heapq","bisect","shutil","tempfile","glob","pathlib/__init__","asyncio/tasks","concurrent/futures/_base","logging/handlers","smtplib","ftplib","imaplib","socketserver","selectors","functools","random","locale","codecs","tokenize","unittest/mock"]
    f=ex.map(ask,[(200+i,m) for i,m in enumerate(extra) if os.path.exists(f"{B}/clean/Lib/{m}.py") and funcs(f"{B}/clean/Lib/{m}.py")[2]])
    b=[t for t in b if t][:16]; f=list(f)
T=[t for t in json.load(open(B+"/tasks.json")) if t["set"] in("tune","sealed")]+b+f; json.dump(T,open(B+"/tasks.json","w"),indent=1)
d=f"{B}/work/200"
for t in f:
    d=f"{B}/work/{t['id']}"
    if not os.path.isdir(d): subprocess.run(["cp","-Rc",B+"/clean",d]); subprocess.run("git init -q && git add -A && git -c user.name=dev -c user.email=dev@example.com commit -qm 'Import library'",shell=True,cwd=d)
for t in b+f: print(t["id"],t["set"],t["module"],t.get("name",""),"|",t["ask"][:170])
