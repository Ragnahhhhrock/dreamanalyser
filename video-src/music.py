# Self-synthesised upbeat track: 120 BPM, 24 s, F major-ish pop/house. numpy only.
import numpy as np, wave
SR=44100; BPM=120; B=60/BPM; DUR=24.0
N=int(SR*DUR); L=np.zeros(N); R=np.zeros(N)
t_=lambda d: np.arange(int(SR*d))/SR
def add(sig,start,pan=0.0,g=1.0):
    i=int(start*SR); s=sig[:max(0,N-i)]*g
    L[i:i+len(s)]+=s*(1-pan)*0.5*2**.5*0.71; R[i:i+len(s)]+=s*(1+pan)*0.5*2**.5*0.71
def env(n,a=.005,d=.2):
    t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/d)
def kick():
    t=t_(.35); f=50+120*np.exp(-t*30); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-t*9)*1.0
def snare():
    t=t_(.25); n=np.random.randn(len(t)); return (n*np.exp(-t*18)*.5+np.sin(2*np.pi*190*t)*np.exp(-t*25)*.4)
def hat(open_=False):
    t=t_(.2 if open_ else .05); n=np.random.randn(len(t)); n=np.diff(n,prepend=0)
    return n*np.exp(-t*(15 if open_ else 80))*.12
def saw(f,d,cut=1.0):
    t=t_(d); x=np.zeros_like(t)
    for k in range(1,14):
        if f*k>9000: break
        x+=np.sin(2*np.pi*f*k*t)/k*(cut**(k-1))
    return x
def note(m): return 440*2**((m-69)/12)
np.random.seed(3)
# progression (bars of 2 s): F  Dm  Bb  C   -> MIDI roots
prog=[(53,[65,69,72]),(50,[62,65,69]),(46,[62,65,70]),(48,[64,67,72])]
bars=int(DUR/(4*B))
for bar in range(bars):
    t0=bar*4*B; root,ch=prog[bar%4]
    intro = bar==0
    drop  = bar>=1
    for beat in range(4):
        tb=t0+beat*B
        if drop or beat>=2: add(kick(),tb,g=.9)
        if drop and beat in (1,3): add(snare(),tb,g=.55)
        add(hat(),tb+B/2,pan=.3,g=.8)
        if drop: add(hat(),tb+B/4,pan=-.3,g=.35); add(hat(),tb+3*B/4,pan=-.3,g=.35)
    # bass: offbeat octave pumping 8ths
    for e in range(8):
        tb=t0+e*B/2; m=root-12+(12 if e%2 else 0)
        s=saw(note(m),B/2*.9,cut=.55)*env(int(SR*B/2*.9),.003,.12); add(s,tb,g=.32)
    # chord stabs on offbeats
    if drop:
        for e in (1,3,4,6):
            tb=t0+e*B/2
            for m in ch:
                s=saw(note(m),.22,cut=.7)*env(int(SR*.22),.004,.07)
                add(s,tb,pan=(m%3-1)*.4,g=.07)
    # pluck arpeggio 16ths, bright
    if bar>=2:
        pat=[0,1,2,1,0,2,1,2]
        for e in range(16):
            m=ch[pat[e%8]]+12; tb=t0+e*B/4
            tt=t_(.18); s=(np.sin(2*np.pi*note(m)*tt)+.3*np.sin(4*np.pi*note(m)*tt))*env(len(tt),.002,.06)
            add(s,tb,pan=.5 if e%2 else -.5,g=.08)
# riser into end card (18.5 -> 20.5) + crash on 20.5
t=t_(2.0); f=300+2500*(t/2)**2; n=np.random.randn(len(t))*.15*(t/2)**2
add(np.sin(2*np.pi*np.cumsum(f)/SR)*.05*(t/2)+n,18.5)
tc=t_(2.5); add(np.random.randn(len(tc))*np.exp(-tc*2.2)*.2,20.5)
add(kick(),20.5,g=1.2)
# fade last 1.5 s
fade=np.ones(N); k=int(1.5*SR); fade[-k:]=np.linspace(1,0,k)**1.5
st=np.stack([L,R],1)*fade[:,None]
# soft-clip + normalise
st=np.tanh(st*1.4); st/=np.abs(st).max()/0.9
with wave.open('music.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st*32767).astype('<i2').tobytes())
print('ok')
