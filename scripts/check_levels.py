"""Every skill named in hooks/levels.ts is in the library, and gate.ts knows which ones the Skill tool can load."""
import pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
levels, gate = ((root / "hooks" / f).read_text() for f in ("levels.ts", "gate.ts"))
names = set(re.findall(r"(?:lead|support|review): '([\w-]+)'", levels)) | {"plan", "code-review", "security-review", "skill-chooser"}
listed = set(re.findall(r"'([\w-]+)'", re.search(r"LISTED = new Set\((.*?)\)", gate)[1]))
bad = []
for n in sorted(names):
    f = root / "skills" / n / "SKILL.md"
    if not f.exists():
        bad.append(f"{n} is not in the library")
    elif n != "skill-chooser" and ("disable-model-invocation: true" in f.read_text().split("---")[1]) == (n in listed):
        bad.append(f"{n} is on the wrong side of LISTED in gate.ts")
print("\n".join(bad) or f"ok, {len(names)} skills")
sys.exit(bool(bad))
