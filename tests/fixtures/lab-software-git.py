import hashlib, os, subprocess, tempfile
from pathlib import Path

checks = 0
def expect(actual, expected):
    global checks
    assert actual == expected, (actual, expected)
    checks += 1

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    env = dict({k: v for k, v in os.environ.items() if not k.startswith('GIT_')}, GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull, GIT_TEMPLATE_DIR=str(root/'empty'), GIT_AUTHOR_NAME='Learner', GIT_AUTHOR_EMAIL='learner@example.invalid', GIT_COMMITTER_NAME='Learner', GIT_COMMITTER_EMAIL='learner@example.invalid', LC_ALL='C')
    (root/'empty').mkdir()
    repo = root/'repo'; repo.mkdir()
    def git(*args, code=0):
        p = subprocess.run(['git', *args], cwd=repo, env=env, text=True, capture_output=True)
        expect(p.returncode, code)
        return p.stdout.strip()
    def write(name, value):
        (repo/name).write_text(value+'\n', encoding='utf-8')
    def commit(message):
        git('add', '.'); git('commit', '-qm', message)
        return git('rev-parse', 'HEAD')
    git('init', '-q', '-b', 'main', '--object-format=sha1')
    git('config', 'core.autocrlf', 'false')
    git('config', 'commit.gpgsign', 'false')
    write('a.txt','base'); write('b.txt','base'); base=commit('base')
    write('a.txt','staged'); git('add','a.txt'); write('a.txt','working')
    expect(git('show','HEAD:a.txt'),'base')
    expect(git('show',':a.txt'),'staged')
    expect((repo/'a.txt').read_text(),'working\n')
    expect(git('status','--porcelain'),'MM a.txt')
    # Verify the two distinct diff boundaries taught in the exercise.
    unstaged=git('diff','--','a.txt'); staged_diff=git('diff','--staged','--','a.txt')
    expect('-staged\n+working' in unstaged, True)
    expect('-base\n+staged' in staged_diff, True)
    blob=git('rev-parse',':a.txt'); data=b'staged\n'
    expect(blob,hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest())
    git('commit','-qm','staged snapshot'); staged=git('rev-parse','HEAD')
    expect(git('show','HEAD:a.txt'),'staged')
    expect(git('status','--porcelain').strip(),'M a.txt')
    expect(git('rev-parse','HEAD^'),base)
    expect(git('cat-file','-t',blob),'blob')
    expect(git('cat-file','-t','HEAD^{tree}'),'tree')
    expect(git('cat-file','-t','HEAD'),'commit')
    git('restore','a.txt')
    git('switch','-qc','feature'); write('b.txt','feature'); feature=commit('feature')
    git('switch','-q','main'); git('merge','--ff-only','feature')
    expect(git('rev-parse','HEAD'),feature)
    expect(git('rev-parse','HEAD^'),staged)
    git('switch','-qc','side'); write('a.txt','side'); side=commit('side')
    git('switch','-q','main'); write('b.txt','main'); main=commit('main')
    expect(git('merge-base','main','side'),feature)
    git('merge','--no-edit','side')
    expect(git('rev-parse','HEAD^1'),main); expect(git('rev-parse','HEAD^2'),side)
    expect(git('show','HEAD:a.txt'),'side'); expect(git('show','HEAD:b.txt'),'main')
    common=git('rev-parse','HEAD')
    git('switch','-qc','conflict'); write('a.txt','theirs'); theirs=commit('theirs')
    git('switch','-q','main'); write('a.txt','ours'); ours=commit('ours')
    git('merge','--no-edit','conflict',code=1)
    expect(git('rev-parse','HEAD'),ours)
    expect(git('merge-base','main','conflict'),common)
    expect(git('show',':1:a.txt'),'side'); expect(git('show',':2:a.txt'),'ours'); expect(git('show',':3:a.txt'),'theirs')
    write('a.txt','resolved'); git('add','a.txt'); git('commit','-qm','resolve')
    expect(git('rev-parse','HEAD^1'),ours); expect(git('rev-parse','HEAD^2'),theirs)
    expect(git('show','HEAD:a.txt'),'resolved'); expect(git('status','--porcelain'),'')
    expect(git('remote'),'')
print(f'{checks} checks passed')
