import asyncio
import json
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
WORK = DOCS / "video_build"
WORK.mkdir(parents=True, exist_ok=True)
OUT_MP4 = DOCS / "tapeglass-even-g2-demo.mp4"

VOICE = "en-US-GuyNeural"

SCENES = [
    {
        "id": "01_tape",
        "image": "tapeglass-tape.png",
        "text": (
            "Welcome to TapeGlass, a glanceable exchange tape, paper-execution, and Telegram trade HUD "
            "built natively with Even Hub SDK zero point zero point sixteen for Even Realities G2 smart glasses. "
            "Active traders constantly pull out their phone during meetings or walks just to check Bitcoin, Solana, "
            "or open PnL. TapeGlass puts live Binance market tickers, open positions, and a custom four-bit monochrome "
            "green sparkline chart directly on G2's five hundred seventy six by two hundred eighty eight micro-OLED display."
        ),
    },
    {
        "id": "02_detail",
        "image": "tapeglass-detail.png",
        "text": (
            "Scroll with the R1 ring or G2 temple to switch between BTC, ETH, SOL, TON, and BNB — the sparkline image "
            "container updates via updateImageRawData with an entry-price dotted baseline and live unrealized PnL. "
            "Tap any asset to open its focused action HUD: Buy five hundred dollars paper, Move five hundred dollars from "
            "Spot to Margin, Take Profit fifty percent, Arm a two-percent price alert, or Send a live PnL card to Telegram."
        ),
    },
    {
        "id": "03_confirm",
        "image": "tapeglass-confirm.png",
        "text": (
            "TapeGlass is designed for fast, safe read-and-write control. Say a short phrase into the G2 four-microphone "
            "array — like Move five hundred dollars from spot to margin — or pick a quick action from the contextual menu. "
            "Every write action stages an explicit YES or NO confirmation card on the glasses before touching the paper "
            "wallet ledger, keeping hands-free execution fast and safe with zero real funds at risk."
        ),
    },
    {
        "id": "04_menu",
        "image": "tapeglass-menu.png",
        "text": (
            "Here you see the native SDK zero point zero point fourteen contextual menuObject overlay alongside our "
            "optional Telegram trade-card mirror, which posts formatted execution summaries straight to your Telegram chat "
            "via your local bot token. TapeGlass is packaged as a ready-to-install tapeglass dot ehpk bundle, verified with "
            "unit tests and strict TypeScript, and open-sourced for the Exchanges and Telegram tracks. Thanks for watching!"
        ),
    },
]


async def synth_all():
    for s in SCENES:
        mp3 = WORK / f"{s['id']}.mp3"
        comm = edge_tts.Communicate(s["text"], VOICE, rate="+4%")
        await comm.save(str(mp3))


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        text=True,
    )
    return float(json.loads(out)["format"]["duration"])


def build_video():
    asyncio.run(synth_all())
    clips = []
    for s in SCENES:
        img = DOCS / s["image"]
        mp3 = WORK / f"{s['id']}.mp3"
        dur = probe_duration(mp3) + 0.5
        clip = WORK / f"{s['id']}.mp4"
        vf = (
            "scale=1920:1080:force_original_aspect_ratio=decrease,"
            "pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#020403,"
            "format=yuv420p"
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-loop", "1", "-i", str(img), "-i", str(mp3),
                "-c:v", "libx264", "-tune", "stillimage", "-preset", "veryfast",
                "-r", "24", "-t", f"{dur:.2f}", "-vf", vf,
                "-c:a", "aac", "-b:a", "192k", "-shortest", str(clip),
            ],
            check=True,
        )
        clips.append(clip)

    concat_txt = WORK / "concat.txt"
    concat_txt.write_text("\n".join(f"file '{c.as_posix()}'" for c in clips), encoding="utf-8")
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(OUT_MP4)],
        check=True,
    )
    print(f"SUCCESS: {OUT_MP4} ({OUT_MP4.stat().st_size} bytes, {probe_duration(OUT_MP4):.1f}s)")


if __name__ == "__main__":
    build_video()
