"""Measure all FLAC loops via ffmpeg's EBU R128 meter and save no source files."""
from pathlib import Path
import subprocess, re
for path in sorted((Path(__file__).resolve().parents[2]/'public/sound/v1').glob('*.flac')):
    report = subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(path),'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,check=True,text=True).stderr
    lufs, peak = re.search(r'Summary:.*?I:\s*([-.\d]+) LUFS.*?Peak:\s*([-.\d]+) dBFS',report,re.S).groups()
    print(path.name,lufs,'LUFS',peak,'dBTP')
