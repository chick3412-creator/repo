#!/usr/bin/env python3
"""차분한 제품 홍보 숏폼 렌더러. 사용: render.py 설정.json [--check-only]
장면 목록에서 자막 시각과 음악 길이를 계산하므로, 장면을 바꿔도 시각을 손으로 고칠 필요가 없다."""
import sys, os, json, hashlib, subprocess, tempfile, glob, shutil, re
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

W, H, FPS = 1080, 1920, 60
X, Y, BAND = 80, 250, 900          # 자막 왼쪽 위 위치, 어두운 블러 띠 높이
SMALL, BIG = 50, 84                # 글자 크기
SCALE = f"scale={W}:{H}:flags=lanczos+accurate_rnd+full_chroma_int"
BLUR = f"crop={W}:{BAND}:0:0,gblur=sigma=24,colorchannelmixer=rr=0.4:gg=0.4:bb=0.4,eq=saturation=0.85"
TAG = "setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709"

def run(cmd): subprocess.run([str(c) for c in cmd], check=True)
def ff(*a): run(["ffmpeg", "-v", "error", "-y", *a])
def probe(p, entries, *extra):
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", *extra, "-show_entries", entries, "-of", "json", p]))
def size(p):   # 휴대폰 영상은 가로로 저장하고 회전 정보만 붙이므로, 보이는 방향의 크기를 돌려준다
    st = probe(p, "stream=width,height:stream_side_data=rotation", "-select_streams", "v:0")["streams"][0]
    rot = next((d["rotation"] for d in st.get("side_data_list", []) if "rotation" in d), 0)
    return (st["height"], st["width"]) if abs(int(rot)) % 180 == 90 else (st["width"], st["height"])
def log(cmd): return subprocess.run([str(c) for c in cmd], capture_output=True, text=True).stderr

def font(weight, workdir):
    name = f"Pretendard-{weight}.otf"
    for d in (os.path.join(workdir, "글꼴"), "작업/글꼴", os.path.expanduser("~/.cache/pretendard")):
        if os.path.exists(os.path.join(d, name)): return os.path.join(d, name)
    d = os.path.expanduser("~/.cache/pretendard"); os.makedirs(d, exist_ok=True)
    with tempfile.TemporaryDirectory() as t:   # 글꼴이 없으면 npm 공식 패키지에서 받는다
        subprocess.run(["npm", "pack", "pretendard", "--silent"], cwd=t, check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["tar", "xzf", glob.glob(t + "/*.tgz")[0], "-C", t], check=True)
        for f in glob.glob(t + "/package/**/Pretendard-*.otf", recursive=True): shutil.copy(f, d)
    return os.path.join(d, name)

def scene_frames(s): return round((s["end"] - s["start"]) / s.get("speed", 1) * FPS)

def make_scene(s, outdir):
    n = scene_frames(s); src = s["src"]
    key = hashlib.sha1((json.dumps(s, sort_keys=True) + str(os.path.getmtime(src))).encode()).hexdigest()[:12]
    out = os.path.join(outdir, f"장면_{key}.mp4")
    if os.path.exists(out): return out
    sw, sh = size(src); z = s.get("zoom", 1); ax, ay = s.get("anchor", [0.5, 0.5])
    cw = min(sw, sh * W / H) / z; ch = cw * H / W
    crop = f"crop={int(cw)//2*2}:{int(ch)//2*2}:{int((sw-cw)*ax)}:{int((sh-ch)*ay)}"
    low = cw < W                       # 1080보다 작은 원본만 선명하게 보정
    speed = s.get("speed", 1); f = []
    if low: f.append("deblock=filter=weak:block=8")
    f += [crop, SCALE]
    if low: f.append("unsharp=5:5:0.7:5:5:0,cas=0.5")
    f.append(f"setpts=(PTS-STARTPTS)/{speed}")
    if speed < 1:                      # 느리게: 겹친 프레임을 빼고 사이 화면을 만들어 끊김을 줄인다
        f += ["mpdecimate", "tpad=stop_mode=clone:stop_duration=0.4",
              f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none"]
    f += [f"fps={FPS}", "tpad=stop_mode=clone:stop=6", "setsar=1", "format=yuv420p", TAG]
    pre = ["-ignore_editlist", "1"] if s.get("hidden") else []
    tmp = out + ".tmp.mp4"
    ff(*pre, "-ss", s["start"], "-t", s["end"] - s["start"], "-i", src, "-vf", ",".join(f), "-frames:v", n, "-an",
       "-c:v", "libx264", "-crf", "4", "-preset", "veryfast", "-r", FPS, "-video_track_timescale", "60000", tmp)
    got = int(probe(tmp, "stream=nb_read_packets", "-count_packets", "-select_streams", "v:0")["streams"][0]["nb_read_packets"])
    if got != n: sys.exit(f"장면 길이가 모자람: {src} {s['start']}~{s['end']} (필요 {n}, 실제 {got}). end를 줄이세요")
    os.rename(tmp, out); return out

def text_img(small, big, fonts):
    rows = [(small, SMALL, fonts[0], (255, 255, 255, 225))] if small else []
    rows += [(t, BIG, fonts[1], (255, 255, 255, 255)) for t in big]
    m = []
    for t, sz, fp, col in rows:
        f = ImageFont.truetype(fp, sz); tr = -0.02 * sz
        m.append((t, f, tr, col, int(sum(f.getlength(c) for c in t) + tr * (len(t) - 1)), sum(f.getmetrics()), int(sz * 0.18)))
    size = (max(r[4] for r in m) + 20, sum(r[5] for r in m) + sum(r[6] for r in m[1:]) + 20)
    im = Image.new("RGBA", size); sh = Image.new("RGBA", size); y = 10
    for i, (t, f, tr, col, _, h, g) in enumerate(m):
        y += g if i else 0; x = 10
        for c in t:
            ImageDraw.Draw(sh).text((x, y + 3), c, font=f, fill=(0, 0, 0, 150)); ImageDraw.Draw(im).text((x, y), c, font=f, fill=col)
            x += f.getlength(c) + tr
        y += h
    sh = sh.filter(ImageFilter.GaussianBlur(5)); sh.alpha_composite(im); return sh

def count(t): return sum(0.5 if ord(c) < 128 else 1 for c in t)
def lum(a):
    a = np.where(a <= .03928, a / 12.92, ((a + .055) / 1.055) ** 2.4); return a @ np.array([.2126, .7152, .0722])

def main():
    cfg = json.load(open(sys.argv[1], encoding="utf-8")); check_only = "--check-only" in sys.argv
    work = cfg.get("workdir", "작업/" + cfg["name"]); os.makedirs(work, exist_ok=True); out = cfg["out"]
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    if os.path.exists(out) and not check_only: sys.exit(f"이미 있는 파일: {out} — 이전 판을 덮지 않게 새 이름을 쓰세요")
    scenes = cfg["scenes"]; starts = [0]
    for s in scenes: starts.append(starts[-1] + scene_frames(s))
    T = [f / FPS for f in starts]; total = T[-1]
    fonts = (font("SemiBold", work), font("ExtraBold", work))
    # 자막: 장면 번호(1부터)로 지정 → 시각은 장면에서 계산
    logo = None
    if cfg.get("logo"):
        logo = Image.open(cfg["logo"]).convert("RGBA"); lw = 300
        logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS); logo.save(f"{work}/로고.png")
    caps, boxes = [], []
    for i, c in enumerate(cfg["captions"]):
        a, b = c["scenes"][0], c["scenes"][-1]; s, e = T[a - 1], T[b]
        if a == 1: s = 0.25
        im = text_img(c.get("small", ""), c["big"], fonts); p = f"{work}/글씨{i+1}.png"; im.save(p)
        has = bool(c.get("logo") and logo); y = Y + (logo.height + 36 if has else 0)
        caps.append(dict(c, s=s, e=e, png=p, y=y, has=has, scn=range(a, b + 1)))
        boxes.append((s, e, X, y, X + im.width, y + im.height))
        if has: boxes.append((s, e, X + 10, Y, X + 10 + logo.width, Y + logo.height))
    v = np.clip((BAND - np.arange(BAND)) / (BAND * .55), 0, 1) ** 1.4 * 255
    Image.fromarray(np.repeat(v[:, None], W, 1).astype(np.uint8)).save(f"{work}/블러마스크.png")
    clean = f"{work}/글씨없음.mp4"
    if not check_only:
        with ThreadPoolExecutor(3) as ex: parts = list(ex.map(lambda s: make_scene(s, work), scenes))
        with open(f"{work}/목록.txt", "w", encoding="utf-8") as f:
            f.writelines(f"file '{os.path.abspath(p)}'\n" for p in parts)
        ff("-f", "concat", "-safe", "0", "-i", f"{work}/목록.txt", "-c", "copy", clean)
        ins = ["-i", clean, "-loop", "1", "-t", str(total), "-i", f"{work}/블러마스크.png"]
        en = "+".join(f"between(t\\,{c['s']}\\,{c['e']})" for c in caps)
        fc = f"[0:v]split[a][b];[b]{BLUR}[bl];[1:v]format=gray[mk];[bl][mk]alphamerge,format=rgba,colorchannelmixer=aa=0.95[bd];[a][bd]overlay=0:0:enable='{en}'[v0];"
        cur, k = "v0", 2
        for c in caps:
            layers = [(c["png"], X, f"{c['y']}+16*max(0\\,1-(t-{c['s']})/0.3)")]
            if c["has"]: layers.append((f"{work}/로고.png", X + 10, str(Y)))
            for p, x, y in layers:
                ins += ["-loop", "1", "-t", str(total), "-i", p]
                fc += f"[{k}:v]format=rgba,fade=in:st={c['s']}:d=0.3:alpha=1[t{k}];[{cur}][t{k}]overlay=x={x}:y='{y}':enable='between(t\\,{c['s']}\\,{c['e']})'[v{k}];"
                cur = f"v{k}"; k += 1
        enc = ["-t", total, "-frames:v", starts[-1],  # -t가 없으면 반복 입력 때문에 끝나지 않는다
               "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-r", FPS, "-pix_fmt", "yuv420p",
               "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart"]
        aud = []
        if cfg.get("music"):
            ins += ["-stream_loop", "-1", "-t", str(total), "-i", cfg["music"]]
            fc += f"[{k}:a]atrim=0:{total},afade=t=in:d=0.6,afade=t=out:st={max(0,total-2.2)}:d=2.2,loudnorm=I=-18:TP=-2:LRA=7,aresample=48000[au];"
            aud = ["-map", "[au]", "-c:a", "aac", "-b:a", "192k"]
        ff(*ins, "-filter_complex", fc.rstrip(";"), "-map", f"[{cur}]", *aud, *enc, out)
        srt = lambda t: f"{int(t//3600):02}:{int(t//60%60):02}:{int(t%60):02},{int(round(t%1*1000))%1000:03}"
        with open(os.path.splitext(out)[0] + ".srt", "w", encoding="utf-8") as f:
            for i, c in enumerate(caps, 1): f.write(f"{i}\n{srt(c['s'])} --> {srt(c['e'])}\n" + "\n".join([c.get("small", "")] * bool(c.get("small")) + c["big"]) + "\n\n")
    # ---- 검사 ----
    print("장면 시각"); [print(f"  {i+1:>2}. {T[i]:6.2f}~{T[i+1]:6.2f}초  {os.path.basename(s['src'])} {s.get('note','')}") for i, s in enumerate(scenes)]
    bad = []
    def chk(name, val, ok):
        print(f"  {'통과' if ok else '실패'}  {name}: {val}"); bad.extend([] if ok else [name])
    print("검사")
    ov = sum(1 for i, a in enumerate(boxes) for b in boxes[i+1:] if a[0] < b[1] and b[0] < a[1] and a[2] < b[4] and b[2] < a[4] and a[3] < b[5] and b[3] < a[5])
    chk("글씨·로고 겹침", ov, ov == 0)
    o = sum(b[4] > W - 40 or b[5] > BAND * .7 for b in boxes); chk("화면(어두운 띠) 밖 글씨", o, o == 0)
    lines = [l for c in caps for l in [c.get("small", "")] + c["big"] if l]
    m = max(map(count, lines)); chk("한 줄 최대 글자 (16 이하)", m, m <= 16)
    m = max(sum(count(l) for l in [c.get("small", "")] + c["big"]) / (c["e"] - c["s"]) for c in caps); chk("1초 최대 글자 (12 이하)", f"{m:.1f}", m <= 12)
    n = sum(l[-1] in ".,。" for l in lines); chk("줄 끝 마침표·쉼표", n, n == 0)
    jobs = [(c, T[j-1] + (T[j] - T[j-1]) * r) for c in caps for j in c["scn"] for r in (.3, .8)]
    def contrast(job):
        c, t = job; bx = next(b for b in boxes if b[0] == c["s"] and b[3] == c["y"])
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t), "-i", clean, "-loop", "1", "-i", f"{work}/블러마스크.png", "-filter_complex",
            f"[0:v]split[a][b];[b]{BLUR}[bl];[1:v]format=gray[m];[bl][m]alphamerge,format=rgba,colorchannelmixer=aa=0.95[d];[a][d]overlay=0:0,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "-"])
        a = np.frombuffer(raw, np.uint8).reshape(H, W, 3)[bx[3]:bx[5], bx[2]:bx[4]] / 255.
        return 1.05 / (np.percentile(lum(a), 90) + .05), t
    with ThreadPoolExecutor(4) as ex: r = min(ex.map(contrast, jobs))
    chk("흰 글씨 명암비 최저 (3 이상)", f"{r[0]:.1f} ({r[1]:.1f}초)", r[0] >= 3)
    sheet = f"{work}/{os.path.splitext(os.path.basename(out))[0]}_모음.jpg"
    cmds = [["ffmpeg", "-i", out, "-an", "-vf", "scale=270:-1,blackdetect=d=0.05,freezedetect=n=0.001:d=8", "-f", "null", "-"],
            ["ffmpeg", "-i", out, "-vn", "-af", "loudnorm=print_format=summary", "-f", "null", "-"],
            ["ffmpeg", "-i", clean, "-vf", "scale=180:-1,select='gt(scene,0.25)',showinfo", "-an", "-f", "null", "-"],
            ["ffmpeg", "-v", "error", "-y", "-i", out, "-vf", f"fps=1,scale=180:-1,tile=8x{-(-int(total+1)//8)}", "-frames:v", "1", sheet]]
    with ThreadPoolExecutor(4) as ex: logs = list(ex.map(log, cmds))
    n = len(re.findall("black_start|freeze_start", logs[0])); chk("검은 화면·8초 넘게 멈춤", n, n == 0)
    cuts = [float(x) for x in re.findall(r"pts_time:([0-9.]+)", logs[2])]
    stray = [t for t in cuts if min(abs(t - x) for x in T) > 0.02 and min(abs(t - x) for x in T) < 0.2]
    stray += [a for a, b in zip(cuts, cuts[1:]) if b - a < 0.2 and a not in stray]   # 짧게 번쩍이는 컷
    chk("컷 옆에 끼어든 딴 장면", stray or 0, not stray)
    st = probe(out, "stream=codec_type,width,height,r_frame_rate,nb_frames"); vs = [s for s in st["streams"] if s["codec_type"] == "video"][0]
    chk("화면·fps·장수", f"{vs['width']}x{vs['height']} {vs['r_frame_rate']} {vs['nb_frames']}장", (vs["width"], vs["height"], vs["r_frame_rate"], int(vs["nb_frames"])) == (W, H, "60/1", starts[-1]))
    if cfg.get("music"):
        g = lambda k: float(re.search(k + r":\s+(-?[0-9.]+)", logs[1])[1]); i, p = g("Input Integrated"), g("Input True Peak")
        chk("음악 크기 LUFS / 최고 dBTP", f"{i} / {p}", -20 <= i <= -16 and p <= -1)
    for p in sorted({s["src"] for s in scenes}):
        q = size(p)
        if min(q) < 1080: print(f"  주의  저해상도 원본 {q[0]}x{q[1]}: {p} → 고해상도 원본을 요청할 것")
    print(f"결과: {out} ({total:.2f}초)\n모음 그림: {sheet}\n" + (f"실패 {len(bad)}개: {bad}" if bad else "모두 통과")); sys.exit(bool(bad))
main()
