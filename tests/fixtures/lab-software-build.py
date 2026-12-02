import hashlib, json, os, subprocess, tempfile, time
from pathlib import Path

checks = 0
def expect(actual, expected):
    global checks
    assert actual == expected, (actual, expected)
    checks += 1

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    env = {k:v for k,v in os.environ.items() if not k.startswith(('npm_config_', 'NPM_CONFIG_', 'MAKE'))}
    env.update(LC_ALL='C', NPM_CONFIG_USERCONFIG=str(root/'user.npmrc'), NPM_CONFIG_GLOBALCONFIG=str(root/'global.npmrc'), NPM_CONFIG_CACHE=str(root/'cache'))
    def run(cwd, *args, success=True):
        p = subprocess.run(args, cwd=cwd, env=env, capture_output=True, text=True, timeout=30)
        assert (p.returncode == 0) == success, p.stderr
        expect(p.returncode == 0, success)
        return p.stdout
    build = root/'build'; build.mkdir()
    def write(name, value):
        (build/name).write_text(value, encoding='utf-8')
    correct = 'app: a.out b.out\n\t@echo app\n\t@cat a.out b.out > app\na.out: a.txt\n\t@echo a\n\t@cp a.txt a.out\nb.out: b.txt\n\t@echo b\n\t@cp b.txt b.out\n'
    write('Makefile', correct); write('a.txt','A1\n'); write('b.txt','B1\n')
    def make(*args):
        return run(build,'make','--silent','--no-print-directory','-j1',*args).splitlines()
    def edit(name, value):
        # Wait for a distinct mtime even on coarse filesystems.
        time.sleep(1.1); write(name,value)
    def result(value): expect((build/'app').read_text(),value)
    expect(make(),['a','b','app']); result('A1\nB1\n')
    expect(make(),[])
    edit('a.txt','A2\n'); expect(make(),['a','app']); result('A2\nB1\n')
    (build/'b.out').unlink(); expect(make(),['b','app']); result('A2\nB1\n')
    digest = hashlib.sha256((build/'app').read_bytes()).hexdigest()
    expect(make('-B'),['a','b','app']); expect(hashlib.sha256((build/'app').read_bytes()).hexdigest(),digest)
    write('Makefile',correct.replace('b.out: b.txt','b.out:'))
    edit('b.txt','B2\n'); expect(make(),[]); result('A2\nB1\n')
    write('Makefile',correct); expect(make(),['b','app']); result('A2\nB2\n')
    app = root/'project'; app.mkdir(); dep = root/'dep'; dep.mkdir()
    def manifest(path,obj): path.write_text(json.dumps(obj),encoding='utf-8')
    manifest(dep/'package.json',{'name':'lesson-dep','version':'1.0.0','main':'index.js'})
    (dep/'index.js').write_text('module.exports = 42;\n',encoding='utf-8')
    config = {'name':'lesson-project','version':'1.0.0','private':True,'dependencies':{'lesson-dep':'file:../dep'}}
    manifest(app/'package.json',config)
    def npm(*args, success=True):
        return run(app,'npm',*args,'--offline','--ignore-scripts','--no-audit','--no-fund',success=success)
    npm('install','--package-lock-only')
    lock = (app/'package-lock.json').read_bytes(); lock_data = json.loads(lock)
    expect(lock_data['packages']['']['dependencies'],config['dependencies'])
    expect(lock_data['packages']['node_modules/lesson-dep']['link'],True)
    npm('ci'); expect(run(app,'node','-p',"require('lesson-dep')").strip(),'42')
    (app/'node_modules'/'stale.txt').write_text('old')
    npm('ci'); expect((app/'node_modules'/'stale.txt').exists(),False)
    expect((app/'package-lock.json').read_bytes(),lock)
    config['dependencies']['lesson-missing']='file:../dep2'
    dep2=root/'dep2'; dep2.mkdir(); manifest(dep2/'package.json',{'name':'lesson-missing','version':'1.0.0'})
    manifest(app/'package.json',config)
    npm('ci',success=False); expect((app/'package-lock.json').read_bytes(),lock)
print(f'{checks} checks passed')
