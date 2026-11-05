import pytest

from app.adapters.urls import UrlError, parse_video_url
from app.services.transcript import parse_transcript


@pytest.mark.parametrize("url,platform", [
    ("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s", "youtube"),
    ("https://youtu.be/dQw4w9WgXcQ?si=abc", "youtube"),
    ("https://m.youtube.com/shorts/dQw4w9WgXcQ", "youtube"),
    ("youtube.com/embed/dQw4w9WgXcQ", "youtube"),
    ("https://www.tiktok.com/@user.name/video/7234567890123456789", "tiktok"),
    ("https://vm.tiktok.com/ZMabc123/", "tiktok"),
    ("https://www.instagram.com/reel/Cabc123xyz/", "instagram"),
    ("https://instagram.com/p/Cabc123xyz/?igsh=1", "instagram"),
    ("https://www.facebook.com/watch/?v=123456789012345", "facebook"),
    ("https://m.facebook.com/reel/123456789012345", "facebook"),
    ("https://fb.watch/abcDEF12/", "facebook"),
    ("https://www.facebook.com/someuser/videos/123456789012345/", "facebook"),
])
def test_platform_detection(url, platform):
    assert parse_video_url(url).platform == platform


@pytest.mark.parametrize("url,code", [
    ("", "invalid_url"),
    ("not a url", "invalid_url"),
    ("ftp://youtube.com/watch?v=dQw4w9WgXcQ", "invalid_url"),
    ("https://youtube.com/watch", "invalid_url"),
    ("https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "unsupported_platform"),
    ("https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ", "unsupported_platform"),
    ("https://user:pw@youtube.com/watch?v=dQw4w9WgXcQ", "invalid_url"),
    ("http://127.0.0.1/watch?v=dQw4w9WgXcQ", "invalid_url"),
    ("https://youtube.com:8443/watch?v=dQw4w9WgXcQ", "invalid_url"),
    ("https://example.com/video", "unsupported_platform"),
    ("https://www.tiktok.com/@user", "invalid_url"),
])
def test_rejections(url, code):
    with pytest.raises(UrlError) as e:
        parse_video_url(url)
    assert e.value.code == code


def test_bracket_timestamps():
    p = parse_transcript("[00:05] Hello there\n[01:02] Vitamin D cures things\n[1:01:01] bye")
    assert p.has_timestamps and [s.start for s in p.segments] == [5.0, 62.0, 3661.0]
    assert "[01:02] Vitamin D cures things" in p.marked_text


def test_own_line_and_bare_timestamps():
    p = parse_transcript("0:05\nHello\n0:09\nWorld")
    assert [(s.start, s.text) for s in p.segments] == [(5.0, "Hello"), (9.0, "World")]
    p2 = parse_transcript("0:05 Hello\n0:09 World")
    assert [s.start for s in p2.segments] == [5.0, 9.0]


def test_srt_and_vtt():
    srt = "1\n00:00:01,500 --> 00:00:03,000\nHello\nthere\n\n2\n00:01:10,000 --> 00:01:12,000\nSecond\n"
    p = parse_transcript(srt)
    assert [(s.start, s.text) for s in p.segments] == [(1.5, "Hello there"), (70.0, "Second")]
    vtt = "WEBVTT\n\n00:02.000 --> 00:04.000\n<c>Hi</c> you\n"
    assert parse_transcript(vtt).segments[0].start == 2.0


def test_plain_text_has_no_timestamps():
    p = parse_transcript("I think we met at 10:30 yesterday.\nSecond line")
    assert not p.has_timestamps and p.segments[0].start is None
