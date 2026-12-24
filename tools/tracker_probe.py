"""Run tracker.py on a runner and print the file it writes, between markers, so
the first tracker.json can be committed from a machine that cannot reach the feeds."""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parent.parent
r = subprocess.run([sys.executable, "-u", str(root / "tracker.py")], capture_output=True, text=True)
print(r.stdout, "\nWARNINGS\n", r.stderr)
print("<<<JSON"); print((root / "tracker.json").read_text()); print("JSON>>>")
sys.exit(r.returncode)
