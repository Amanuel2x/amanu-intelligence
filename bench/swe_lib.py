"""SWE-bench Verified without Docker. A task is a checkout at its base commit with no later history. Grading follows the official rule:
every FAIL_TO_PASS and PASS_TO_PASS test must pass once the official test files are put over whatever Claude left."""
import json,os,re,subprocess
B=os.path.dirname(os.path.abspath(__file__)); PY=B+"/venv/bin/python"
ALL={r["instance_id"]:r for r in json.load(open(B+"/verified.json"))}
def checkout(t,d):
    os.makedirs(d); g=f"{B}/{t['repo'].split('/')[1]}.git"
    subprocess.run(f"git -C '{g}' archive {t['base_commit']} | tar x -C '{d}'",shell=True,check=True)
    subprocess.run("git init -q && git add -A -f && git -c user.name=dev -c user.email=dev@example.com commit -qm Import",shell=True,cwd=d,check=True)
def files(t): return re.findall(r"^diff --git a/\S+ b/(\S+)$",t["test_patch"],re.M)
def patch(d,text): return subprocess.run(["git","apply","--whitespace=nowarn","-"],input=text,text=True,cwd=d,capture_output=True).returncode==0
def tests(t,d):
    """name -> passed, for every test in the files the official test patch touches"""
    env={**os.environ,"PYTHONPATH":d,"PYTHONDONTWRITEBYTECODE":"1","LANG":"en_US.UTF-8","PYTHONIOENCODING":"utf8","PYTHONWARNINGS":""}
    if t["repo"]=="django/django":
        m=sorted({f[6:-3].replace("/",".") for f in files(t) if f.startswith("tests/") and f.endswith(".py")})
        cmd=[PY,"tests/runtests.py","--verbosity","2","--settings=test_sqlite","--parallel","1",*m]
    else: cmd=[PY,"bin/test","-C","--verbose",*[f for f in files(t) if f.endswith(".py")]]
    try:p=subprocess.run(cmd,cwd=d,env=env,capture_output=True,text=True,errors="replace",timeout=240)
    except subprocess.TimeoutExpired:return {}
    r={};named=None
    for l in (p.stdout+"\n"+p.stderr).splitlines():
        l=l.strip()
        if t["repo"]=="django/django":
            m=re.match(r"(test_\w+ \([\w.]+\))$",l) # a test with a docstring prints its name first and the result a line later
            if m:named=m[1]
            m=re.match(r"(.*?) \.\.\. (ok|OK|FAIL|ERROR|skipped|expected failure)",l)
            if m:
                r[m[1]]=m[2] not in("FAIL","ERROR")
                if named:r[named]=r[m[1]]
                named=None
        else:
            m=re.match(r"(test_\w+)\s+(ok|F|E|f|X|s)\b",l)
            if m:r[m[1]]=m[2] not in("F","E")
    return r
def grade(t,d):
    """official test files over Claude's, then the official rule"""
    g=f"{B}/{t['repo'].split('/')[1]}.git"
    for f in files(t):
        o=subprocess.run(["git","-C",g,"show",f"{t['base_commit']}:{f}"],capture_output=True); p=f"{d}/{f}"
        if o.returncode==0: os.makedirs(os.path.dirname(p),exist_ok=True); open(p,"wb").write(o.stdout)
        elif os.path.exists(p): os.remove(p)
    if not patch(d,t["test_patch"]): return False
    r=tests(t,d); return all(r.get(n) for n in json.loads(t["FAIL_TO_PASS"])+json.loads(t["PASS_TO_PASS"]))
