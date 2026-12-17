import importlib.util
import ssl
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("prepare", Path(__file__).parents[2] / "scripts/migration/prepare.py")
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)

HUB = '''<nav><a href="/donate">Donate</a><h4>Not a card</h4></nav>
<h2>Resources</h2><h2>For staff</h2>
<a href="https://nest360.org/project/job-aids/"><img src="https://nest360.org/wp-content/uploads/2025/08/Aids.jpg" alt="Aids on a ward"></a>
<h4><a href="https://nest360.org/project/job-aids/">Job Aids</a></h4><p>Reference sheets for the ward.</p>
<a href="https://www.youtube.com/watch?v=abc&amp;ab_channel=NEST360"><img data-src="/wp-content/uploads/video.png" alt=""></a>
<h4>Staff video</h4><p>An orientation.</p>
<h2>For families</h2>
<a href="https://nest360.org/project/shared/"><img src="/wp-content/uploads/generic.jpg"></a><h4>Shared page</h4><p>Also for families.</p>
<a href="https://nest360.org/project/later/"><img src="/wp-content/uploads/generic.jpg"></a><h4>Later page</h4>'''

JOB_AIDS = '''<header><h1>Site header</h1><a href="/wp-content/uploads/header.pdf">Header file</a></header>
<h2>Job Aids</h2><p>Our job aids, for the ward.</p><p>Contact <a href="mailto:x@nest360.org">us</a> for copies.</p>
<h4>Oxygen Concentrator</h4>
<p><a href="/wp-content/uploads/canta.pdf">Canta</a> NEW</p>
<p><a href="/wp-content/uploads/canta_PT-Final.pdf">Canta</a></p>
<a href="/wp-content/uploads/photo.jpg">Photo</a><a href="https://nest360.org/project/other/">Other page</a>
<h4>Download and fill out the form below.</h4>
<a href="https://nest360.org/guide-attachment/">Download (PDF)</a>
<a href="https://example.org/elsewhere">Somewhere else</a>
<a href="/wp-content/uploads/stray.pdf"></a>
<ul class="et_pb_tabs_controls"><li><a href="#">Data</a></li><li><a href="#">Videos</a></li></ul>
<div class="et_pb_tab et_pb_tab_0 clearfix"><h5>A long sentence describing the data dictionaries.</h5>
  <a href="/wp-content/uploads/dictionary.csv">Dictionary</a></div>
<div class="et_pb_tab et_pb_tab_1 clearfix">
  <iframe title="CPAP: Setting up (2)" src="https://player.vimeo.com/video/222?dnt=1"></iframe>
  <iframe title="CPAP: Introduction (1)" src="https://player.vimeo.com/video/111?dnt=1"></iframe></div>
<footer><a href="/wp-content/uploads/footer.pdf">Footer file</a></footer>'''

SHARED = '''<h1>Shared page heading</h1><p>Shared intro.</p><a href="/wp-content/uploads/canta.pdf">Download</a>
<a href="https://nest360.org/dead-attachment/">Download</a>'''

SOURCES = {
    "cards": {
        "https://nest360.org/project/job-aids/": {
            "contentType": "job-aids",
            "skip": ["https://nest360.org/wp-content/uploads/stray.pdf"],
            "groupTypes": {"Videos": "videos"},
            "items": {"https://nest360.org/guide-attachment/": {"title": "Ward Guide"}},
        },
        "https://www.youtube.com/watch?v=abc": {"contentType": "videos"},
        "https://nest360.org/project/shared/": {"contentType": "guidelines"},
        "https://nest360.org/project/later/": {"contentType": "guidelines"},
    }
}


def fetch_page(url):
    pages = {
        "https://nest360.org/project/job-aids/": JOB_AIDS,
        "https://nest360.org/project/shared/": SHARED,
        "https://nest360.org/project/later/": '<h1>Later</h1><p>Later intro.</p><a href="/wp-content/uploads/later.pdf">Later file</a>',
        "https://nest360.org/guide-attachment/": '<a href="https://nest360.org/wp-content/uploads/guide.pdf">x</a>',
    }
    if url not in pages:
        raise OSError(f"HTTP Error 404: {url}")
    return pages[url]


def fetch_file(url):
    return {"file": "downloads/" + "0" * 64 + ".pdf", "sha256": "0" * 64, "mimetype": "application/pdf", "filename": url.rsplit("/", 1)[1]}


def fetch_file_without_pictures(url):
    if url.endswith((".jpg", ".png")):
        raise OSError(f"HTTP Error 404: {url}")
    return fetch_file(url)


class ExtractionTests(unittest.TestCase):
    def setUp(self):
        hub = prepare.read_hub(HUB, {"For staff": "healthcare", "For families": "families"})
        self.hub = hub
        self.manifest = prepare.build(hub, SOURCES, fetch_page, fetch_file)
        self.resources = {r["key"]: r for r in self.manifest["resources"]}

    def test_tls_keeps_certificate_and_hostname_verification_enabled(self):
        context = prepare.tls_context()
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(context.check_hostname)
        self.assertTrue(context.get_ca_certs())

    def test_hub_cards_take_their_section_audience_and_blurb(self):
        self.assertEqual([(c["title"], c["audience"]) for c in self.hub],
                         [("Job Aids", "healthcare"), ("Staff video", "healthcare"), ("Shared page", "families"),
                          ("Later page", "families")])
        self.assertEqual(self.hub[1]["url"], "https://www.youtube.com/watch?v=abc")
        self.assertEqual(self.hub[0]["blurb"], "Reference sheets for the ward.")

    def test_page_groups_come_from_headings_and_tabs(self):
        page = self.manifest["projects"][0]
        self.assertEqual(page["title"], "Job Aids")
        self.assertEqual(page["description"], ["Our job aids, for the ward.", "Contact us for copies."])
        self.assertEqual([g["title"] for g in page["groups"]], ["Oxygen Concentrator", "Data", "Videos"])
        self.assertEqual(page["layout"], "groups")

    def test_files_videos_and_attachments_become_resources(self):
        page = self.manifest["projects"][0]
        oxygen, data, videos = page["groups"]
        canta = self.resources["file:https://nest360.org/wp-content/uploads/canta.pdf"]
        self.assertEqual([self.resources[e["key"]]["title"] for e in oxygen["resources"]], ["Canta", "Canta", "Ward Guide"])
        self.assertEqual([e["isNew"] for e in oxygen["resources"]], [True, False, False], "The NEW badge after a link")
        self.assertEqual(self.resources[oxygen["resources"][1]["key"]]["language"], "pt")
        self.assertEqual(self.resources[oxygen["resources"][2]["key"]]["fileUrl"], "https://nest360.org/wp-content/uploads/guide.pdf",
                         "An attachment page resolves to its file")
        self.assertEqual(canta["summary"], "Part of Job Aids (Oxygen Concentrator).")
        # Videos: in series order, without the number, with their group's content type
        self.assertEqual([self.resources[e["key"]]["title"] for e in videos["resources"]], ["CPAP: Introduction", "CPAP: Setting up"])
        self.assertEqual(self.resources[videos["resources"][0]["key"]]["videoUrl"], "https://vimeo.com/111")
        self.assertEqual(self.resources[videos["resources"][0]["key"]]["contentType"], "videos")
        self.assertEqual(self.resources[data["resources"][0]["key"]]["contentType"], "job-aids")

    def test_navigation_images_other_pages_and_unlisted_links_are_left_out(self):
        urls = " ".join(r.get("fileUrl") or r.get("videoUrl") or r.get("externalUrl") for r in self.manifest["resources"])
        for left_out in ["header.pdf", "footer.pdf", "photo.jpg", "project/other", "example.org", "stray.pdf"]:
            self.assertNotIn(left_out, urls)

    def test_a_file_on_two_pages_is_one_resource_for_both_audiences(self):
        canta = self.resources["file:https://nest360.org/wp-content/uploads/canta.pdf"]
        self.assertEqual(canta["audience"], ["healthcare", "families"])
        self.assertEqual(canta["title"], "Canta", "The words of whichever page names it, not \"Download\"")
        shared = self.manifest["projects"][1]
        self.assertEqual(shared["title"], "Shared page", "The hub card's title")
        self.assertEqual(shared["layout"], "list")

    def test_dead_links_are_skipped_and_reported(self):
        self.assertEqual([s["url"] for s in self.manifest["skipped"]], ["https://nest360.org/dead-attachment/"])

    def test_an_off_site_card_is_a_resource_described_by_its_blurb(self):
        video = self.resources["video:https://www.youtube.com/watch?v=abc"]
        self.assertEqual((video["title"], video["summary"], video["audience"]), ("Staff video", "An orientation.", ["healthcare"]))

    def test_a_card_s_picture_becomes_its_page_s_image_or_its_thumbnail(self):
        job_aids, shared, later = self.manifest["projects"]
        self.assertEqual((job_aids["image"]["filename"], job_aids["image"]["alt"]), ("Aids.jpg", "Aids on a ward"))
        self.assertFalse("image" in shared or "image" in later, "A picture on several cards is a placeholder, and left out")
        video = self.resources["video:https://www.youtube.com/watch?v=abc"]
        self.assertEqual((video["image"]["filename"], video["image"]["alt"]), ("video.png", "Staff video"),
                         "A lazy-loaded picture; with no alt text, the card's title")
        # A picture that can't be fetched is reported, and the card is imported without it
        manifest = prepare.build(self.hub, SOURCES, fetch_page, fetch_file_without_pictures)
        self.assertNotIn("image", manifest["projects"][0])
        self.assertIn("https://nest360.org/wp-content/uploads/2025/08/Aids.jpg", [s["url"] for s in manifest["skipped"]])

    def test_a_card_without_settings_stops_the_run(self):
        with self.assertRaisesRegex(ValueError, "no settings"):
            prepare.build(self.hub, {"cards": {}}, fetch_page, fetch_file)

    def test_files_must_be_what_their_name_says(self):
        self.assertTrue(prepare.looks_like(b"%PDF-1.7 ...", "pdf"))
        self.assertFalse(prepare.looks_like(b"<!DOCTYPE html><title>Not found</title>", "pdf"))
        self.assertTrue(prepare.looks_like(b"PK\x03\x04...", "docx"))
        self.assertTrue(prepare.looks_like(b"Variable,Label\nage,Age\n", "csv"))
        self.assertFalse(prepare.looks_like(b"<html>error</html>", "csv"))
        self.assertTrue(prepare.looks_like(b"\xff\xd8\xff\xe0...", "jpg"))
        self.assertFalse(prepare.looks_like(b"<html>error</html>", "png"))

    def test_title_from_a_file_name_is_the_last_resort(self):
        self.assertEqual(prepare.file_title("https://nest360.org/wp-content/uploads/2021/03/N360_Clinical-Scenarios-CPAP.pdf"),
                         "Clinical Scenarios CPAP")


if __name__ == "__main__":
    unittest.main()
