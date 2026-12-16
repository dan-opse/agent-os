import sys,os,tempfile,subprocess
from pathlib import Path
import numpy as np
with tempfile.TemporaryDirectory() as d:
    root=Path(d)/'Library/Application Support/AgentOS'
    root.mkdir(parents=True)
    (root/'voice.onnx').symlink_to(Path.home()/'Library/Application Support/AgentOS/voice.onnx')
    def run(mode,x=b'',success=True):
        r=subprocess.run([sys.executable,'voice.py',mode],input=x,capture_output=True,env={'HOME':d,'PATH':'/usr/bin:/bin'})
        print(mode,r.stdout.decode().strip())
        assert (r.returncode==0)==success and r.stdout
    def wav(path):
        data=Path(path).read_bytes()
        return data[data.index(b'data')+8:]
    x=wav(sys.argv[1]) if len(sys.argv)>2 else np.random.default_rng(3).normal(0,.08,32000).astype('<f4').tobytes()
    run('verify',x,False)
    run('enroll',bytes(len(x)),False)
    for _ in range(3):run('enroll',x)
    run('verify',x)
    if len(sys.argv)>2:run('verify',wav(sys.argv[2]),False)
    run('verify',bytes(len(x)),False)
    run('verify',x[:4000],False)
    assert (root/'speaker.npy').stat().st_mode&0o777==0o600
    run('forget')
    assert not (root/'speaker.npy').exists()
