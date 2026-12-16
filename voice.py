"""Local speaker check. Filterbank adapted from OpenUltron voice_id.py,
Copyright 2026 Nitish, Apache-2.0. Modified enrollment and verification.
WeSpeaker VoxCeleb ResNet34 LM, CC BY 4.0, https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM
"""
import hashlib, os, sys, tempfile
from pathlib import Path
from functools import lru_cache
import numpy as np
SR=16000
ROOT=Path.home()/'Library/Application Support/AgentOS'
MODEL=ROOT/'voice.onnx'
SHA256='7bb2f06e9df17cdf1ef14ee8a15ab08ed28e8d0ef5054ee135741560df2ec068'
@lru_cache(maxsize=1)
def _mel_bank() -> np.ndarray:
    """Kaldi's 80 triangular mel filters over 256 FFT bins (20 Hz to 8 kHz)."""

    def mel(f):
        return 1127.0 * np.log(1.0 + np.asarray(f) / 700.0)

    edges = np.linspace(mel(20.0), mel(SR / 2), 82)
    bins = mel(np.arange(256) * SR / 512)
    lo, mid, hi = edges[:-2, None], edges[1:-1, None], edges[2:, None]
    up = (bins - lo) / (mid - lo)
    down = (hi - bins) / (hi - mid)
    return np.maximum(0.0, np.minimum(up, down))  # (80, 256)


def fbank(audio: np.ndarray) -> np.ndarray:
    """(frames, 80) log-mel features, mean-normalized, like Kaldi/WeSpeaker."""
    x = audio.astype(np.float64) * 32768.0
    n = 1 + (len(x) - 400) // 160
    frames = x[np.arange(400)[None, :] + 160 * np.arange(n)[:, None]]
    frames -= frames.mean(axis=1, keepdims=True)
    frames[:, 1:] -= 0.97 * frames[:, :-1].copy()
    frames[:, 0] *= 0.03
    window = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(400) / 399)) ** 0.85
    power = np.abs(np.fft.rfft(frames * window, 512)) ** 2
    feats = np.log(np.maximum(power[:, :256] @ _mel_bank().T, 1.19e-7))
    return (feats - feats.mean(axis=0)).astype(np.float32)


def reject(msg):
    print(msg)
    raise SystemExit(1)

def vector(raw):
    if len(raw)%4 or len(raw)>22*SR*4: reject("Invalid recording.")
    x=np.frombuffer(raw,dtype='<f4')
    if not np.isfinite(x).all() or len(x)<SR: reject("Please speak a full sentence.")
    energy=np.sqrt(np.mean(x[:len(x)//320*320].reshape(-1,320)**2,axis=1))
    if (energy>max(.001,energy.max()*.08)).sum()<32: reject("Too little speech. Try again closer to the mic.")
    import onnxruntime as ort
    ort.disable_telemetry_events()
    data=MODEL.read_bytes()
    if hashlib.sha256(data).hexdigest()!=SHA256: reject("Voice model checksum failed.")
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=2
    session=ort.InferenceSession(data,opts,providers=['CPUExecutionProvider'])
    v=session.run(None,{'feats':fbank(x)[None]})[0][0]
    if not np.isfinite(v).all() or np.linalg.norm(v)<1e-6: reject("Could not identify speech.")
    return v/np.linalg.norm(v)

def run(action,root=ROOT):
    os.umask(0o077)
    path=root/'speaker.npy'
    if action=='forget':
        path.unlink(missing_ok=True)
        return "Voiceprint removed. Enroll before using voice."
    samples=np.load(path,allow_pickle=False) if path.exists() else np.empty((0,256),np.float32)
    count=len(samples)
    if action=='status':return "Voice enrolled. Ready." if count==3 else f"{count} of 3 voice samples saved."
    if action=='verify' and count!=3: reject("Open Voice setup and record three samples first.")
    if action=='enroll' and count>=3:reject("Already enrolled. Forget voice before replacing it.")
    v=vector(sys.stdin.buffer.read(22*SR*4+1))
    if action=='verify':
        mean=samples.mean(axis=0)
        if not float(v@mean/np.linalg.norm(mean))>=.30: reject("Voice did not match. Try a longer phrase.")
        return "Verified"
    if action!='enroll':reject("Unknown request.")
    if count and not np.all(samples@v>=.24):reject("Different voice or unclear sample. Repeat in a quiet room.")
    with tempfile.NamedTemporaryFile(dir=root,delete=False) as f:
        np.save(f,np.vstack([samples,v]))
    os.replace(f.name,path)
    return "Voice enrolled. Ready." if count==2 else f"{count+1} of 3 samples saved. Record another sentence."

if __name__=='__main__':
    try:print(run(sys.argv[1]))
    except Exception:reject("Voice check unavailable. Check model and local voice files.")
