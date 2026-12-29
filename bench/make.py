"""Plants one random bug per task in a copy of Python's library. The official tests decide what counts as a bug and grade the fix."""
import ast,json,os,random,re,shutil,subprocess,sys,sysconfig,concurrent.futures as cf
B=os.path.dirname(os.path.abspath(__file__)); PY=sys.executable; SRC=sysconfig.get_path("stdlib")
M={"textwrap":"test_textwrap","configparser":"test_configparser","shlex":"test_shlex","fnmatch":"test_fnmatch","difflib":"test_difflib","argparse":"test_argparse","statistics":"test_statistics","fractions":"test_fractions","urllib/parse":"test_urlparse","http/cookies":"test_http_cookies","mimetypes":"test_mimetypes","calendar":"test_calendar","gettext":"test_gettext","pprint":"test_pprint","reprlib":"test_reprlib","optparse":"test_optparse","ipaddress":"test_ipaddress","html/parser":"test_htmlparser","graphlib":"test_graphlib","dataclasses":"test_dataclasses","plistlib":"test_plistlib","csv":"test_csv","cmd":"test_cmd","sched":"test_sched","string/__init__":"test_string","tomllib/_parser":"test_tomllib","json/encoder":"test_json","email/_header_value_parser":"test_email","traceback":"test_traceback","inspect":"test_inspect","zipfile/__init__":"test_zipfile","tarfile":"test_tarfile","http/cookiejar":"test_http_cookiejar","ast":"test_ast","pstats":"test_pstats","filecmp":"test_filecmp"}
SWAP={ast.Lt:"<=",ast.LtE:"<",ast.Gt:">=",ast.GtE:">",ast.Eq:"!=",ast.NotEq:"==",ast.In:"not in",ast.NotIn:"in",ast.Is:"is not",ast.IsNot:"is"}
def run(lib,test,timeout=60):
    try:p=subprocess.run([PY,"-m","unittest","test."+test],cwd=os.path.dirname(lib),env={**os.environ,"PYTHONPATH":lib,"PYTHONDONTWRITEBYTECODE":"1"},capture_output=True,text=True,timeout=timeout)
    except subprocess.TimeoutExpired:return None
    return p.stderr
def bad(out): return sorted(set(re.findall(r"^(?:FAIL|ERROR): (\w+) \(([\w.]+)",out,re.M)))
def sites(text):
    """Every single change that could be planted, as (start, end, new text)."""
    L=text.split("\n"); off=[0]
    for l in L: off.append(off[-1]+len(l.encode())+1)
    at=lambda n,e=False: off[(n.end_lineno if e else n.lineno)-1]+(n.end_col_offset if e else n.col_offset)
    raw=text.encode(); out=[]
    for fn in ast.walk(ast.parse(text)):
        if not isinstance(fn,ast.FunctionDef): continue
        for n in ast.walk(fn):
            if isinstance(n,ast.Compare) and len(n.ops)==1 and type(n.ops[0]) in SWAP: out.append((at(n.left,True),at(n.comparators[0])," "+SWAP[type(n.ops[0])]+" ",n))
            elif isinstance(n,ast.BinOp) and isinstance(n.op,(ast.Add,ast.Sub)) and isinstance(n.right,ast.Constant) and isinstance(n.right.value,int): out.append((at(n.right),at(n.right,True),str(n.right.value+1),n))
            elif isinstance(n,ast.BoolOp) and len(n.values)==2: out.append((at(n.values[0],True),at(n.values[1])," or " if isinstance(n.op,ast.And) else " and ",n))
            elif isinstance(n,ast.Return) and isinstance(n.value,ast.Constant) and isinstance(n.value.value,bool): out.append((at(n.value),at(n.value,True),str(not n.value.value),n))
    keep=[]
    for a,b,new,n in out:
        old=raw[a:b].decode()
        if "\n" in old or "(" in old or ")" in old: continue
        keep.append((a,b,new,n.lineno))
    return sorted(set(keep))
def task(x):
    i,mod=x; test=M[mod]; r=random.Random(f"amanu-{i}-{mod}"); d=f"{B}/work/{i:02}"; lib=d+"/Lib"
    shutil.rmtree(d,ignore_errors=True); subprocess.run(["mkdir","-p",B+"/work"]); subprocess.run(["cp","-Rc",B+"/clean",d],check=True)
    base=run(lib,test)
    if base is None or bad(base) or "Ran 0" in base or "\nOK" not in base: return i,mod,None,"tests do not pass clean"
    p=f"{lib}/{mod}.py"; text=open(p).read(); S=sites(text); r.shuffle(S)
    for a,b,new,line in S[:14]:
        raw=text.encode(); open(p,"wb").write(raw[:a]+new.encode()+raw[b:])
        out=run(lib,test)
        if out is None: continue
        f=bad(out)
        if 1<=len(f)<=4 and all(n.startswith("test") for n,_ in f):
            return i,mod,{"id":i,"module":mod,"test":test,"line":line,"old":raw[a:b].decode(),"new":new,"failing":f,"evidence":out[-6000:]},"ok"
    return i,mod,None,"no fitting bug"
if __name__=="__main__":
    c=B+"/clean"
    if not os.path.isdir(c):
        os.makedirs(c); shutil.copytree(SRC,c+"/Lib",ignore=shutil.ignore_patterns("__pycache__","site-packages","lib-dynload","config-*","idlelib","ensurepip","*.so","turtledemo","*.exe"),symlinks=False)
        open(c+"/README.md","w").write("# pylib\n\nOur fork of the Python 3.14 standard library. The code is in `Lib/`, the tests in `Lib/test/`.\n"); 
        open(c+"/Makefile","w").write("PY = %s\ntest:\n\tPYTHONPATH=Lib $(PY) -m unittest test.$(T)\n"%PY)
    with cf.ThreadPoolExecutor(8) as ex: R=list(ex.map(task,enumerate(M)))
    ok=[t for *_,t,_ in R if t]; json.dump(ok,open(B+"/tasks.json","w"),indent=1)
    for i,m,t,w in R: print(i,m,w,t and (t["line"],t["old"].strip(),"->",t["new"].strip(),len(t["failing"])))
